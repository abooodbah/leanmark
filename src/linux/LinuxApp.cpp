#include "LinuxApp.h"

#include "core/Places.h"

#include <gio/gio.h>
#include <libsoup/soup.h>

#include <algorithm>
#include <array>
#include <cctype>
#include <charconv>
#include <cmath>
#include <cstdio>
#include <ctime>
#include <memory>
#include <optional>
#include <string_view>
#include <utility>
#include <vector>

namespace leanmark::linux_host {
namespace {

constexpr char kReaderUrl[] = "leanmark-app://app/reader.html";
constexpr char kAppScheme[] = "leanmark-app";
constexpr char kAppHost[] = "app";
constexpr char kDocumentScheme[] = "leanmark-doc";
constexpr char kDocumentHost[] = "document";
constexpr char kDocumentBaseUrl[] = "leanmark-doc://document/";
constexpr char kInstanceDataKey[] = "leanmark-linux-app";
constexpr std::uint64_t kMaximumImageBytes = 64ull * 1024ull * 1024ull;
// One drop opens at most this many files, as on Windows, where it is also the
// number of paths a second launch forwards.
constexpr std::size_t kMaximumForwardedPaths = 64;

#ifndef LEANMARK_INSTALL_ASSETS_DIR
#define LEANMARK_INSTALL_ASSETS_DIR "/usr/share/leanmark/assets"
#endif

// The build's version, from package.json through CMake. The settings panel
// names it, and the update check compares releases with it.
#ifndef LEANMARK_VERSION
#define LEANMARK_VERSION ""
#endif

std::string LowercaseAscii(std::string value) {
    std::transform(value.begin(), value.end(), value.begin(), [](char character) {
        const auto byte = static_cast<unsigned char>(character);
        return byte >= 'A' && byte <= 'Z'
                   ? static_cast<char>(byte - 'A' + 'a')
                   : character;
    });
    return value;
}

bool StartsWithInsensitive(
    std::string_view value,
    std::string_view prefix) {
    if (value.size() < prefix.size()) {
        return false;
    }
    for (std::size_t index = 0; index < prefix.size(); ++index) {
        if (std::tolower(static_cast<unsigned char>(value[index])) !=
            std::tolower(static_cast<unsigned char>(prefix[index]))) {
            return false;
        }
    }
    return true;
}

// A code block's copy: the page sends at most 2,000,000 UTF-16 units, at most
// three UTF-8 bytes each.
constexpr std::size_t kCopyTextMaxBytes = 6000000;

bool ParseInteger(std::string_view text, long long minimum, long long maximum,
                  long long& value) {
    long long parsed = 0;
    const char* end = text.data() + text.size();
    const auto result = std::from_chars(text.data(), end, parsed);
    if (text.empty() || result.ec != std::errc() || result.ptr != end ||
        parsed < minimum || parsed > maximum) {
        return false;
    }
    value = parsed;
    return true;
}

std::filesystem::path ResolveAssetRoot() {
    const char* overridePath = g_getenv("LEANMARK_ASSETS_DIR");
    if (overridePath != nullptr && overridePath[0] != '\0') {
        return std::filesystem::path(overridePath);
    }

    const std::filesystem::path installed(LEANMARK_INSTALL_ASSETS_DIR);
    std::error_code error;
    if (std::filesystem::is_regular_file(installed / "reader.html", error)) {
        return installed;
    }

    error.clear();
    const auto executable = std::filesystem::read_symlink("/proc/self/exe", error);
    if (!error) {
        const auto adjacent =
            executable.parent_path().parent_path() / "share" / "leanmark" /
            "assets";
        if (std::filesystem::is_regular_file(adjacent / "reader.html", error)) {
            return adjacent;
        }
    }
    return installed;
}

std::string DisplayPath(const std::filesystem::path& path) {
    if (path.empty()) {
        return {};
    }
    char* display = g_filename_display_name(path.c_str());
    if (display == nullptr) {
        return path.string();
    }
    std::string result(display);
    g_free(display);
    return result;
}

std::filesystem::path AbsolutePath(const std::filesystem::path& path) {
    std::error_code error;
    const auto absolute = std::filesystem::absolute(path, error);
    return error ? path : absolute.lexically_normal();
}

std::filesystem::path SettingsFilePath() {
    return std::filesystem::path(g_get_user_config_dir()) / "leanmark" /
           "settings.ini";
}

// The remembered reading positions (docs/reading-positions.md) are state, not
// settings, so they go to the user's state directory.
std::filesystem::path PlacesFilePath();

// The optional update check is per process: GApplication runs every window
// in one process, so one check serves them all and its notice goes to each
// window (docs/update-check.md).
struct UpdateState {
    // Test mode (core/UpdateCheck.h): whether this launch may check, and
    // where it keeps the update values.
    update::LaunchRules rules;
    bool trace = false;       // a test hook other than a smoke test
    bool testScript = false;  // LEANMARK_TEST_SCRIPT is set
    std::optional<update::LocalEndpoint> endpoint;
    std::optional<std::int64_t> now;
    std::optional<std::filesystem::path> store;
    // The saved choice (off unless the user turns it on), when the last
    // check started, and the version the user dismissed.
    bool enabled = false;
    std::int64_t lastCheck = 0;
    std::string dismissed;
    // This process: a newer release it found, whether a page has been
    // shown, and whether its one check has started.
    std::optional<update::Version> found;
    bool pageShown = false;
    bool started = false;
    // Moves on each time the user turns the check off; an answer to a
    // request started before that is dropped (update::KeepsAnswer).
    unsigned generation = 0;
    // The request in flight, cancelled at its total deadline.
    GCancellable* cancel = nullptr;
    guint deadline = 0;
    std::vector<LinuxApp*> windows;
};

UpdateState& Updates() {
    static UpdateState state;
    return state;
}

std::optional<update::Version> CurrentVersion() {
    return update::ParseVersion(LEANMARK_VERSION);
}

// The key file that holds the update check's values: the user's settings
// file, or in test mode only the store the test passed with
// --update-check-store. Empty when they stay in memory.
std::filesystem::path UpdateStorePath(const std::filesystem::path& userSettings) {
    const UpdateState& state = Updates();
    switch (state.rules.values) {
        case update::UpdateValues::UserSettings:
            return userSettings;
        case update::UpdateValues::TestStore:
            return *state.store;
        case update::UpdateValues::Memory:
            break;
    }
    return {};
}

// Under a test hook the host reports the check on standard output, so a
// test can follow it.
void TraceUpdate(const std::string& event) {
    if (!Updates().trace) {
        return;
    }
    std::printf("LEANMARK_UPDATE %s\n", event.c_str());
    std::fflush(stdout);
}

bool IsTrustedReaderUri(const char* uri) {
    return uri != nullptr &&
           (g_strcmp0(uri, kReaderUrl) == 0 ||
            g_strcmp0(uri, "about:blank") == 0);
}

bool DecodeUriPath(
    const char* uri,
    const char* expectedScheme,
    const char* expectedHost,
    std::string* decodedPath) {
    if (uri == nullptr) {
        return false;
    }
    const std::string lowercaseUri = LowercaseAscii(uri);
    if (lowercaseUri.find("%00") != std::string::npos) {
        return false;
    }

    GError* error = nullptr;
    GUri* parsed = g_uri_parse(uri, G_URI_FLAGS_NONE, &error);
    if (parsed == nullptr) {
        g_clear_error(&error);
        return false;
    }

    const char* scheme = g_uri_get_scheme(parsed);
    const char* host = g_uri_get_host(parsed);
    const char* path = g_uri_get_path(parsed);
    const bool originMatches =
        scheme != nullptr && host != nullptr && path != nullptr &&
        g_ascii_strcasecmp(scheme, expectedScheme) == 0 &&
        g_ascii_strcasecmp(host, expectedHost) == 0;
    if (!originMatches) {
        g_uri_unref(parsed);
        return false;
    }

    char* decoded = g_uri_unescape_string(path, nullptr);
    g_uri_unref(parsed);
    if (decoded == nullptr) {
        return false;
    }
    *decodedPath = decoded;
    g_free(decoded);
    return decodedPath->find('\\') == std::string::npos;
}

void FinishSchemeError(
    WebKitURISchemeRequest* request,
    GIOErrorEnum code,
    const char* message) {
    GError* error = g_error_new_literal(G_IO_ERROR, code, message);
    webkit_uri_scheme_request_finish_error(request, error);
    g_error_free(error);
}

void FinishFileRequest(
    WebKitURISchemeRequest* request,
    const std::filesystem::path& path,
    const char* contentType,
    std::uint64_t maximumBytes) {
    GFile* file = g_file_new_for_path(path.c_str());
    GError* error = nullptr;
    GFileInfo* info = g_file_query_info(
        file,
        G_FILE_ATTRIBUTE_STANDARD_TYPE "," G_FILE_ATTRIBUTE_STANDARD_SIZE,
        G_FILE_QUERY_INFO_NONE,
        nullptr,
        &error);
    if (info == nullptr ||
        g_file_info_get_file_type(info) != G_FILE_TYPE_REGULAR) {
        g_clear_object(&info);
        g_object_unref(file);
        g_clear_error(&error);
        FinishSchemeError(request, G_IO_ERROR_NOT_FOUND, "Resource not found.");
        return;
    }

    const goffset signedSize = g_file_info_get_size(info);
    if (signedSize < 0 ||
        static_cast<std::uint64_t>(signedSize) > maximumBytes) {
        g_object_unref(info);
        g_object_unref(file);
        FinishSchemeError(
            request, G_IO_ERROR_NO_SPACE, "Resource exceeds its safety limit.");
        return;
    }

    GFileInputStream* stream = g_file_read(file, nullptr, &error);
    g_object_unref(info);
    g_object_unref(file);
    if (stream == nullptr) {
        g_clear_error(&error);
        FinishSchemeError(
            request, G_IO_ERROR_PERMISSION_DENIED, "Resource could not be read.");
        return;
    }

    webkit_uri_scheme_request_finish(
        request,
        G_INPUT_STREAM(stream),
        static_cast<gint64>(signedSize),
        contentType);
    g_object_unref(stream);
}

std::optional<const char*> AppAssetContentType(std::string_view relativePath) {
    if (relativePath == "reader.html") {
        return "text/html";
    }
    if (relativePath == "reader.css") {
        return "text/css";
    }
    if (relativePath == "reader.js" ||
        relativePath == "vendor/mermaid.min.js") {
        return "application/javascript";
    }

    static constexpr std::array<std::string_view, 5> kFontFiles = {
        "fonts/ibm-plex-sans-latin-400-normal.woff2",
        "fonts/ibm-plex-sans-latin-500-normal.woff2",
        "fonts/ibm-plex-sans-latin-600-normal.woff2",
        "fonts/ibm-plex-serif-latin-600-normal.woff2",
        "fonts/ibm-plex-mono-latin-400-normal.woff2"};
    if (std::find(kFontFiles.begin(), kFontFiles.end(), relativePath) !=
        kFontFiles.end()) {
        return "font/woff2";
    }
    if (const char* lazyType = core::LazyAssetContentType(relativePath)) {
        return lazyType;
    }
    return std::nullopt;
}

std::optional<const char*> ImageContentType(
    const std::filesystem::path& path) {
    const std::string extension = LowercaseAscii(path.extension().string());
    if (extension == ".png") {
        return "image/png";
    }
    if (extension == ".jpg" || extension == ".jpeg") {
        return "image/jpeg";
    }
    if (extension == ".gif") {
        return "image/gif";
    }
    if (extension == ".webp") {
        return "image/webp";
    }
    if (extension == ".svg") {
        return "image/svg+xml";
    }
    if (extension == ".avif") {
        return "image/avif";
    }
    return std::nullopt;
}

}  // namespace

LinuxApp* LinuxApp::Create(
    GtkApplication* application,
    std::filesystem::path initialPath,
    bool smokeTest,
    int* smokeExitCode) {
    auto* instance = new LinuxApp(
        application, std::move(initialPath), smokeTest, smokeExitCode);
    instance->Initialize();
    return instance;
}

LinuxApp::LinuxApp(
    GtkApplication* application,
    std::filesystem::path initialPath,
    bool smokeTest,
    int* smokeExitCode)
    : application_(application),
      initialPath_(std::move(initialPath)),
      assetRoot_(ResolveAssetRoot()),
      smokeTest_(smokeTest),
      smokeExitCode_(smokeExitCode) {}

LinuxApp::~LinuxApp() {
    auto& windows = Updates().windows;
    windows.erase(std::remove(windows.begin(), windows.end(), this), windows.end());
    if (reloadTimer_ != 0) {
        g_source_remove(reloadTimer_);
    }
    if (smokeTimeout_ != 0) {
        g_source_remove(smokeTimeout_);
    }
    g_clear_object(&directoryMonitor_);
    g_clear_object(&contentManager_);
    g_clear_object(&networkSession_);
    g_clear_object(&webContext_);
}

void LinuxApp::Initialize() {
    Updates().windows.push_back(this);
    LoadSettings();
    window_ = gtk_application_window_new(application_);
    gtk_window_set_default_size(GTK_WINDOW(window_), 1120, 820);
    gtk_widget_set_size_request(window_, 640, 480);
    g_object_set_data(G_OBJECT(window_), kInstanceDataKey, this);
    g_object_weak_ref(G_OBJECT(window_), OnWindowFinalized, this);

    if (!initialPath_.empty()) {
        OpenDocument(initialPath_);
    } else {
        UpdateTitle();
    }

    webContext_ = webkit_web_context_new();
    webkit_web_context_set_cache_model(
        webContext_, WEBKIT_CACHE_MODEL_DOCUMENT_VIEWER);
    webkit_web_context_register_uri_scheme(
        webContext_, kAppScheme, OnAppScheme, this, nullptr);
    webkit_web_context_register_uri_scheme(
        webContext_, kDocumentScheme, OnDocumentScheme, this, nullptr);

    WebKitSecurityManager* securityManager =
        webkit_web_context_get_security_manager(webContext_);
    webkit_security_manager_register_uri_scheme_as_local(
        securityManager, kAppScheme);
    webkit_security_manager_register_uri_scheme_as_secure(
        securityManager, kAppScheme);
    webkit_security_manager_register_uri_scheme_as_local(
        securityManager, kDocumentScheme);
    webkit_security_manager_register_uri_scheme_as_secure(
        securityManager, kDocumentScheme);

    networkSession_ = webkit_network_session_new_ephemeral();
    contentManager_ = webkit_user_content_manager_new();
    g_signal_connect(
        contentManager_,
        "script-message-received::leanmark",
        G_CALLBACK(OnScriptMessage),
        this);
    if (!webkit_user_content_manager_register_script_message_handler(
            contentManager_, "leanmark", nullptr)) {
        g_warning("LeanMark could not register its WebKit message handler.");
    }

    WebKitSettings* settings = webkit_settings_new();
    webkit_settings_set_enable_javascript(settings, TRUE);
    webkit_settings_set_enable_developer_extras(settings, FALSE);
    webkit_settings_set_javascript_can_open_windows_automatically(
        settings, FALSE);
    webkit_settings_set_allow_file_access_from_file_urls(settings, FALSE);
    webkit_settings_set_allow_universal_access_from_file_urls(settings, FALSE);

    webView_ = WEBKIT_WEB_VIEW(g_object_new(
        WEBKIT_TYPE_WEB_VIEW,
        "web-context",
        webContext_,
        "network-session",
        networkSession_,
        "user-content-manager",
        contentManager_,
        "settings",
        settings,
        nullptr));
    g_object_unref(settings);

    ConfigureWebView();
    // The web view stays at 100% so the toolbar keeps its size; the reader
    // zooms the document to the saved level it receives with the host message.
    webkit_web_view_set_zoom_level(webView_, 1.0);
    gtk_window_set_child(GTK_WINDOW(window_), GTK_WIDGET(webView_));

    // WebKit takes a file drop itself and tries to navigate to the file, which
    // the navigation policy refuses. This target sits on the window in the
    // capture phase, so it sees a file drop before the web view does; other
    // drags, such as text inside the page, still reach WebKit.
    GtkDropTarget* dropTarget =
        gtk_drop_target_new(GDK_TYPE_FILE_LIST, GDK_ACTION_COPY);
    gtk_event_controller_set_propagation_phase(
        GTK_EVENT_CONTROLLER(dropTarget), GTK_PHASE_CAPTURE);
    g_signal_connect(dropTarget, "drop", G_CALLBACK(OnFilesDropped), this);
    g_signal_connect(dropTarget, "accept", G_CALLBACK(OnAcceptDrop), nullptr);
    gtk_widget_add_controller(window_, GTK_EVENT_CONTROLLER(dropTarget));

    NavigateToReader();
    gtk_window_present(GTK_WINDOW(window_));
}

void LinuxApp::ConfigureWebView() {
    g_signal_connect(
        webView_, "decide-policy", G_CALLBACK(OnDecidePolicy), this);
    g_signal_connect(webView_, "create", G_CALLBACK(OnCreateWebView), this);
    g_signal_connect(
        webView_, "permission-request", G_CALLBACK(OnPermissionRequest), this);
    g_signal_connect(
        webView_,
        "query-permission-state",
        G_CALLBACK(OnQueryPermissionState),
        this);
    g_signal_connect(
        networkSession_,
        "download-started",
        G_CALLBACK(OnDownloadStarted),
        this);
    g_signal_connect(
        webView_, "script-dialog", G_CALLBACK(OnScriptDialog), this);
    g_signal_connect(
        webView_, "run-file-chooser", G_CALLBACK(OnRunFileChooser), this);
    g_signal_connect(
        webView_, "enter-fullscreen", G_CALLBACK(OnEnterFullscreen), this);
    g_signal_connect(webView_, "print", G_CALLBACK(OnPrint), this);
}

void LinuxApp::NavigateToReader() {
    readerReady_ = false;
    webkit_web_view_load_uri(webView_, kReaderUrl);
}

void LinuxApp::OpenDocument(
    const std::filesystem::path& path,
    bool automaticReload,
    bool atTop) {
    if (!automaticReload) {
        openAtTop_ = atTop;
    }
    if (!core::IsSupportedMarkdownPath(path)) {
        if (automaticReload) {
            SendStatus("LeanMark only reloads Markdown files.", "warning");
            return;
        }
        document_ = {};
        document_.path = AbsolutePath(path);
        document_.directory = document_.path.parent_path();
        document_.error =
            "LeanMark opens .md, .markdown, .mdown, and .mkd files.";
        directOpenError_ = true;
        WatchDocument();
        UpdateTitle();
        SendCurrentView();
        return;
    }

    auto rendered = core::RenderMarkdownFile(path);
    if (!rendered.ok && automaticReload) {
        SendStatus(
            "The file is still changing or cannot be read. Keeping the last "
            "complete view.",
            "warning");
        return;
    }

    const auto previousDirectory = document_.directory;
    document_ = std::move(rendered);
    htmlReleased_ = false;
    directOpenError_ = !document_.ok;
    WatchDocument();
    UpdateTitle();

    if (webView_ == nullptr) {
        return;
    }
    if (readerReady_ && document_.ok &&
        previousDirectory != document_.directory) {
        NavigateToReader();
    } else {
        SendCurrentView();
    }
}

void LinuxApp::OpenDocumentDialog() {
    GtkFileDialog* dialog = gtk_file_dialog_new();
    gtk_file_dialog_set_title(dialog, "Open a Markdown file");

    GtkFileFilter* markdown = gtk_file_filter_new();
    gtk_file_filter_set_name(markdown, "Markdown files");
    for (const char* pattern : {"*.md", "*.markdown", "*.mdown", "*.mkd"}) {
        gtk_file_filter_add_pattern(markdown, pattern);
    }
    GtkFileFilter* allFiles = gtk_file_filter_new();
    gtk_file_filter_set_name(allFiles, "All files");
    gtk_file_filter_add_pattern(allFiles, "*");

    GListStore* filters = g_list_store_new(GTK_TYPE_FILE_FILTER);
    g_list_store_append(filters, markdown);
    g_list_store_append(filters, allFiles);
    gtk_file_dialog_set_filters(dialog, G_LIST_MODEL(filters));
    gtk_file_dialog_set_default_filter(dialog, markdown);
    g_object_unref(markdown);
    g_object_unref(allFiles);
    g_object_unref(filters);

    gtk_file_dialog_open(
        dialog,
        GTK_WINDOW(window_),
        nullptr,
        OnOpenDialogFinished,
        g_object_ref(window_));
}

void LinuxApp::WatchDocument() {
    if (reloadTimer_ != 0) {
        g_source_remove(reloadTimer_);
        reloadTimer_ = 0;
    }
    g_clear_object(&directoryMonitor_);
    if (!document_.ok || document_.directory.empty()) {
        return;
    }

    GFile* directory = g_file_new_for_path(document_.directory.c_str());
    GError* error = nullptr;
    directoryMonitor_ = g_file_monitor_directory(
        directory, G_FILE_MONITOR_WATCH_MOVES, nullptr, &error);
    g_object_unref(directory);
    if (directoryMonitor_ == nullptr) {
        g_clear_error(&error);
        SendStatus("LeanMark could not watch this file for changes.", "warning");
        return;
    }
    g_signal_connect(
        directoryMonitor_, "changed", G_CALLBACK(OnDirectoryChanged), this);
}

void LinuxApp::ScheduleReload() {
    if (reloadTimer_ != 0) {
        g_source_remove(reloadTimer_);
    }
    reloadTimer_ = g_timeout_add(350, OnReloadTimer, this);
}

void LinuxApp::SendCurrentView() {
    if (webView_ == nullptr || !readerReady_) {
        return;
    }

    if (document_.ok && htmlReleased_) {
        // The page reloaded after the HTML was handed over, so read the file
        // again. A failure shows as an error like any other open.
        const std::filesystem::path path = document_.path;
        document_ = core::RenderMarkdownFile(path);
        directOpenError_ = !document_.ok;
        htmlReleased_ = false;
    }

    const std::string theme = core::EscapeJsonString(ThemeName());
    if (document_.path.empty() && !directOpenError_) {
        SendJson("{\"type\":\"empty\",\"theme\":\"" + theme + "\"}");
        return;
    }

    const std::string displayPath = DisplayPath(document_.path);
    const std::string displayName = DisplayPath(document_.path.filename());
    if (!document_.ok) {
        SendJson(
            "{\"type\":\"error\",\"theme\":\"" + theme +
            "\",\"fileName\":\"" + core::EscapeJsonString(displayName) +
            "\",\"path\":\"" + core::EscapeJsonString(displayPath) +
            "\",\"message\":\"" +
            core::EscapeJsonString(document_.error) + "\"}");
        return;
    }

    // One buffer, escaped in place: the HTML is not copied into a separate
    // escaped string and then again into the joined message. SendJson wraps
    // it in the same buffer, so the reserve covers that too.
    std::string json;
    json.reserve(document_.html.size() + document_.html.size() / 8 + 1024);
    json += "{\"type\":\"document\",\"theme\":\"";
    json += theme;
    json += "\",\"fileName\":\"";
    core::AppendJsonString(json, displayName);
    json += "\",\"path\":\"";
    core::AppendJsonString(json, displayPath);
    json.append("\",\"documentBaseUrl\":\"").append(kDocumentBaseUrl);
    json += "\",\"sourceBytes\":";
    json += std::to_string(document_.sourceBytes);
    json += ",\"hasMermaid\":";
    json += document_.hasMermaid ? "true" : "false";
    const auto places = PlacesFilePath();
    if (!places.empty()) {
        const std::string key = core::PlaceKey(document_.path.string());
        json += ",\"placeKey\":\"" + key + "\",\"place\":\"";
        json += openAtTop_ ? std::string() : core::ReadPlace(places, key);
        json += "\"";
    }
    json += ",\"html\":\"";
    core::AppendJsonString(json, document_.html);
    json += "\"}";
    // The page keeps the document from here on; holding a second copy of a
    // large document's HTML for the life of the window would only cost memory.
    std::string().swap(document_.html);
    htmlReleased_ = true;
    SendJson(std::move(json));
}

void LinuxApp::SendStatus(
    std::string_view message,
    std::string_view tone) {
    if (webView_ == nullptr || !readerReady_) {
        return;
    }
    SendJson(
        "{\"type\":\"status\",\"tone\":\"" +
        core::EscapeJsonString(tone) + "\",\"message\":\"" +
        core::EscapeJsonString(message) + "\"}");
}

void LinuxApp::SendJson(std::string script) {
    static constexpr std::string_view kPrefix =
        "window.LeanMarkHost && window.LeanMarkHost.receive(";
    // Wrap the message in place rather than copying it into a second string;
    // for a document that is the size of its HTML again.
    script.insert(0, kPrefix);
    script += ");";
    webkit_web_view_evaluate_javascript(
        webView_,
        script.c_str(),
        static_cast<gssize>(script.size()),
        nullptr,
        kReaderUrl,
        nullptr,
        nullptr,
        nullptr);
}

void LinuxApp::HandleMessage(std::string_view message) {
    if (message == "ready") {
        readerReady_ = true;
        SendJson(
            "{\"type\":\"host\",\"copySource\":true,\"copyText\":true,"
            "\"tabs\":false,\"zoom\":" +
            std::to_string(std::lround(zoom_ * 100.0)) + ",\"width\":\"" +
            core::TextWidthName(width_) + "\",\"version\":\"" +
            core::EscapeJsonString(LEANMARK_VERSION) +
            "\",\"updateCheck\":{\"available\":true,\"enabled\":" +
            (Updates().enabled ? "true" : "false") + "},\"places\":" +
            (PlacesFilePath().empty() ? "false" : "true") + "}");
        SendCurrentView();
        SendUpdate();
        if (smokeTest_) {
            StartSmokeProbe();
        }
        if (Updates().testScript) {
            RunTestScript();
        }
        return;
    }
    if (message == "page-shown") {
        // The reader has painted its first document, error, or empty page:
        // only now may the update check start.
        if (!Updates().pageShown) {
            Updates().pageShown = true;
            TraceUpdate("page-shown");
        }
        MaybeCheckForUpdate();
        return;
    }
    if (message == "update-check|on" || message == "update-check|off") {
        SetUpdateCheck(message == "update-check|on");
        return;
    }
    if (StartsWithInsensitive(message, "open-release|")) {
        OpenRelease(message.substr(13));
        return;
    }
    if (StartsWithInsensitive(message, "dismiss-update|")) {
        DismissUpdate(message.substr(15));
        return;
    }
    if (Updates().testScript && StartsWithInsensitive(message, "test|")) {
        std::printf("LEANMARK_TEST %.*s\n", static_cast<int>(message.size() - 5),
                    message.data() + 5);
        std::fflush(stdout);
        if (message == "test|quit") {
            g_application_quit(G_APPLICATION(application_));
        }
        return;
    }
    if (StartsWithInsensitive(message, "place|")) {
        std::string key;
        std::string place;
        const auto places = PlacesFilePath();
        if (!places.empty() && core::ParsePlaceMessage(message.substr(6), key, place)) {
            core::SavePlace(places, key, place, static_cast<std::uint64_t>(std::time(nullptr)));
        }
        return;
    }
    if (message == "places-clear") {
        const auto places = PlacesFilePath();
        if (!places.empty() && core::ForgetPlaces(places)) {
            SendJson("{\"type\":\"placesCleared\"}");
        } else {
            SendStatus("LeanMark could not remove the reading positions.", "error");
        }
        return;
    }
    if (message == "open-file") {
        OpenDocumentDialog();
        return;
    }
    if (message == "reload") {
        if (!document_.path.empty()) {
            OpenDocument(document_.path);
        }
        return;
    }
    if (message == "smoke-ok" && smokeTest_) {
        // Zoom is the page's job: the web view itself must still be at 100%.
        if (webkit_web_view_get_zoom_level(webView_) != 1.0) {
            CompleteSmoke(false, "The web view zoom level is not 1.0.");
            return;
        }
        CompleteSmoke(true, "Linux WebKit host smoke test passed.");
        return;
    }
    if (message == "smoke-failed" && smokeTest_) {
        CompleteSmoke(false, "Reader DOM did not reach the expected ready state.");
        return;
    }
    if (StartsWithInsensitive(message, "smoke-failed|") && smokeTest_) {
        CompleteSmoke(false, message.substr(13));
        return;
    }
    if (StartsWithInsensitive(message, "open-link|")) {
        HandleLink(message.substr(10));
        return;
    }
    if (StartsWithInsensitive(message, "copy-source|")) {
        CopySource(message.substr(12));
        return;
    }
    if (StartsWithInsensitive(message, "copy-text|")) {
        CopyText(message.substr(10));
        return;
    }
    if (StartsWithInsensitive(message, "zoom|")) {
        const std::string action = LowercaseAscii(std::string(message.substr(5)));
        const int direction = action == "in" ? 1 : action == "out" ? -1 : 0;
        if (direction != 0 || action == "reset") {
            ApplyZoom(core::StepZoom(zoom_, direction), true);
        }
        return;
    }
    if (StartsWithInsensitive(message, "theme|")) {
        // The page already shows the theme it chose. Sending it back made
        // the page draw every diagram a second time, as on no other host.
        theme_ = core::ParseTheme(message.substr(6));
        SaveSettings();
        return;
    }
    if (StartsWithInsensitive(message, "width|")) {
        width_ = core::ParseTextWidth(message.substr(6));
        SaveSettings();
    }
}

void LinuxApp::ApplyZoom(double zoom, bool announce) {
    zoom_ = core::NormalizeZoom(zoom);
    SaveSettings();
    if (announce) {
        SendZoom();
    }
}

void LinuxApp::SendZoom() {
    if (webView_ == nullptr || !readerReady_) {
        return;
    }
    // An integer percentage: std::to_string(double) follows the C locale, which
    // GTK sets from the environment and may write a decimal comma.
    SendJson(
        "{\"type\":\"zoom\",\"percent\":" +
        std::to_string(std::lround(zoom_ * 100.0)) + "}");
}

void LinuxApp::SendCopyResult(long long requestId, bool ok) {
    SendJson(
        "{\"type\":\"copied\",\"requestId\":" + std::to_string(requestId) +
        ",\"ok\":" + (ok ? "true" : "false") + "}");
}

// requestId|text, from a code block's copy button. The text is the page's
// own; OnScriptMessage has capped its length, and it must be UTF-8.
void LinuxApp::CopyText(std::string_view arguments) {
    const std::size_t bar = arguments.find('|');
    long long requestId = 0;
    if (bar == std::string_view::npos ||
        !ParseInteger(arguments.substr(0, bar), 0, 4294967295ll, requestId)) {
        return;
    }
    const std::string text(arguments.substr(bar + 1));
    if (!g_utf8_validate(text.data(), -1, nullptr)) {
        SendCopyResult(requestId, false);
        return;
    }
    gdk_clipboard_set_text(gtk_widget_get_clipboard(window_), text.c_str());
    SendCopyResult(requestId, true);
}

void LinuxApp::CopySource(std::string_view arguments) {
    // requestId|tabId|headingIndex|headingCount. This host shows one document
    // per window, so the tab id is ignored.
    std::array<std::string_view, 4> fields;
    std::size_t start = 0;
    for (std::size_t index = 0; index < fields.size(); ++index) {
        const std::size_t end = arguments.find('|', start);
        const bool last = index + 1 == fields.size();
        if ((end == std::string_view::npos) != last) {
            return;
        }
        fields[index] = arguments.substr(
            start, last ? std::string_view::npos : end - start);
        start = end + 1;
    }
    long long requestId = 0;
    long long headingIndex = 0;
    long long headingCount = 0;
    if (!ParseInteger(fields[0], 0, 4294967295ll, requestId) ||
        !ParseInteger(fields[2], -1, 2147483647ll, headingIndex) ||
        !ParseInteger(fields[3], 0, 2147483647ll, headingCount)) {
        return;
    }
    if (!document_.ok || document_.path.empty()) {
        SendCopyResult(requestId, false);
        SendStatus("Open a document before copying.", "warning");
        return;
    }

    // The copy comes from the file, so it is the exact Markdown. If the heading
    // count no longer matches the page, show the new version first.
    std::string bytes;
    std::string error;
    if (!core::ReadDocumentFile(document_.path, bytes, error)) {
        SendCopyResult(requestId, false);
        SendStatus(error, "error");
        return;
    }
    const auto section = core::ExtractSection(bytes, headingIndex);
    if (headingIndex >= 0 &&
        section.headingCount != static_cast<std::size_t>(headingCount)) {
        SendCopyResult(requestId, false);
        const std::filesystem::path path = document_.path;
        OpenDocument(path, true);
        SendStatus(
            "The file changed on disk, so LeanMark reloaded it. Copy again to "
            "get the current text.",
            "warning");
        return;
    }
    if (!section.ok) {
        SendCopyResult(requestId, false);
        SendStatus(section.error, "warning");
        return;
    }
    gdk_clipboard_set_text(
        gtk_widget_get_clipboard(window_), section.markdown.c_str());
    SendCopyResult(requestId, true);
}

void LinuxApp::HandleLink(std::string_view hrefView) {
    if (hrefView.empty() || hrefView.size() > 8192) {
        return;
    }
    const std::string href(hrefView);
    char* rawScheme = g_uri_parse_scheme(href.c_str());
    if (rawScheme != nullptr) {
        const std::string scheme = LowercaseAscii(rawScheme);
        g_free(rawScheme);
        if (scheme == "http" || scheme == "https" || scheme == "mailto") {
            GError* error = nullptr;
            if (!g_app_info_launch_default_for_uri(href.c_str(), nullptr, &error)) {
                g_clear_error(&error);
                SendStatus("Linux could not open that link.", "error");
            }
        } else {
            SendStatus("That link scheme is blocked for safety.", "warning");
        }
        return;
    }
    if (href.front() == '#') {
        return;
    }

    std::string pathPart = href;
    const std::size_t fragment = pathPart.find('#');
    const bool toHeading =
        fragment != std::string::npos && fragment + 1 < pathPart.size();
    const std::size_t extra = pathPart.find_first_of("?#");
    if (extra != std::string::npos) {
        pathPart.resize(extra);
    }
    if (LowercaseAscii(pathPart).find("%00") != std::string::npos) {
        SendStatus("That local link is not a valid UTF-8 path.", "warning");
        return;
    }
    char* decoded = g_uri_unescape_string(pathPart.c_str(), nullptr);
    if (decoded == nullptr || decoded[0] == '\0') {
        g_free(decoded);
        SendStatus("That local link is not a valid UTF-8 path.", "warning");
        return;
    }
    const std::filesystem::path relative(decoded);
    g_free(decoded);
    if (relative.is_absolute() || relative.has_root_name() ||
        relative.has_root_directory()) {
        SendStatus("Absolute local links are blocked for safety.", "warning");
        return;
    }
    if (!core::IsSupportedMarkdownPath(relative)) {
        SendStatus(
            "LeanMark opens local Markdown links only. Images still display "
            "inside the document.");
        return;
    }

    std::error_code error;
    const auto resolved = std::filesystem::weakly_canonical(
        document_.directory / relative, error);
    if (error || !std::filesystem::is_regular_file(resolved, error)) {
        SendStatus("That linked Markdown file could not be found.", "warning");
        return;
    }
    OpenDocument(resolved, false, toHeading);
}

void LinuxApp::LoadSettings() {
    theme_ = core::Theme::System;
    zoom_ = core::kDefaultZoom;
    width_ = core::kDefaultTextWidth;
    GKeyFile* settings = g_key_file_new();
    if (!g_key_file_load_from_file(
            settings,
            SettingsFilePath().c_str(),
            G_KEY_FILE_NONE,
            nullptr)) {
        g_key_file_unref(settings);
        return;
    }

    char* value = g_key_file_get_string(settings, "Reader", "Theme", nullptr);
    if (value != nullptr) {
        // An unknown name, such as one saved by a later version, gives the
        // system theme.
        theme_ = core::ParseTheme(value);
        g_free(value);
    }

    // Settings from 0.5.0 have no width; that and any unknown name give
    // Narrow, the 0.5.0 column.
    char* width = g_key_file_get_string(settings, "Reader", "Width", nullptr);
    if (width != nullptr) {
        width_ = core::ParseTextWidth(width);
        g_free(width);
    }

    GError* error = nullptr;
    const double zoom = g_key_file_get_double(settings, "Reader", "Zoom", &error);
    if (error == nullptr) {
        zoom_ = core::NormalizeZoom(zoom);
    }
    g_clear_error(&error);
    g_key_file_unref(settings);
}

void LinuxApp::SaveSettings() const {
    const auto settingsPath = SettingsFilePath();
    if (g_mkdir_with_parents(settingsPath.parent_path().c_str(), 0700) != 0) {
        return;
    }

    // The file also holds the update check's values; keep every group and
    // key this function does not set.
    GKeyFile* settings = g_key_file_new();
    g_key_file_load_from_file(
        settings, settingsPath.c_str(), G_KEY_FILE_KEEP_COMMENTS, nullptr);
    g_key_file_set_string(settings, "Reader", "Theme", ThemeName().c_str());
    g_key_file_set_double(settings, "Reader", "Zoom", zoom_);
    g_key_file_set_string(settings, "Reader", "Width", core::TextWidthName(width_));
    gsize length = 0;
    char* data = g_key_file_to_data(settings, &length, nullptr);
    g_key_file_unref(settings);
    if (data != nullptr) {
        g_file_set_contents(
            settingsPath.c_str(), data, static_cast<gssize>(length), nullptr);
        g_free(data);
    }
}

// Update check ---------------------------------------------------------------

namespace {

// Reads the update values from the store. The check is off unless the file
// says true: a store that is gone or cannot be read reads as off, as a
// missing value does on Windows, even when this process read "on" before.
// False when the file cannot be read.
bool ReadUpdateValues(bool includeDismissed) {
    UpdateState& state = Updates();
    const std::filesystem::path path = UpdateStorePath(SettingsFilePath());
    if (path.empty()) {
        return false;
    }
    GKeyFile* settings = g_key_file_new();
    const bool loaded =
        g_key_file_load_from_file(settings, path.c_str(), G_KEY_FILE_NONE, nullptr) == TRUE;
    if (!loaded) {
        state.enabled = false;
        state.lastCheck = 0;
    } else {
        state.enabled = g_key_file_get_boolean(settings, "Updates", "Check", nullptr) == TRUE;
        state.lastCheck = g_key_file_get_int64(settings, "Updates", "LastCheck", nullptr);
        char* dismissed = includeDismissed
                              ? g_key_file_get_string(settings, "Updates", "Dismissed", nullptr)
                              : nullptr;
        if (dismissed != nullptr) {
            if (update::ParseVersion(dismissed)) {
                state.dismissed = dismissed;
            }
            g_free(dismissed);
        }
    }
    g_key_file_unref(settings);
    return loaded;
}

// Writes one update value, the one that changed, into the store, keeping
// every other key as the file has it, so a value another LeanMark process
// saved meanwhile is not overwritten with this one's stale copy. In memory
// (test mode without a store) there is nothing to write. False when the
// value could not be saved.
bool WriteUpdateValue(void (*set)(GKeyFile*)) {
    const std::filesystem::path path = UpdateStorePath(SettingsFilePath());
    if (path.empty()) {
        return Updates().rules.values == update::UpdateValues::Memory;
    }
    if (g_mkdir_with_parents(path.parent_path().c_str(), 0700) != 0) {
        return false;
    }
    GKeyFile* settings = g_key_file_new();
    g_key_file_load_from_file(settings, path.c_str(), G_KEY_FILE_KEEP_COMMENTS, nullptr);
    set(settings);
    gsize length = 0;
    char* data = g_key_file_to_data(settings, &length, nullptr);
    g_key_file_unref(settings);
    bool saved = false;
    if (data != nullptr) {
        saved = g_file_set_contents(path.c_str(), data, static_cast<gssize>(length), nullptr) ==
                TRUE;
        g_free(data);
    }
    return saved;
}

bool SaveUpdateCheck() {
    return WriteUpdateValue([](GKeyFile* file) {
        g_key_file_set_boolean(file, "Updates", "Check", Updates().enabled ? TRUE : FALSE);
    });
}

bool SaveUpdateCheckTime() {
    return WriteUpdateValue([](GKeyFile* file) {
        g_key_file_set_int64(file, "Updates", "LastCheck", Updates().lastCheck);
    });
}

bool SaveUpdateDismissed() {
    return WriteUpdateValue([](GKeyFile* file) {
        g_key_file_set_string(file, "Updates", "Dismissed", Updates().dismissed.c_str());
    });
}

std::filesystem::path PlacesFilePath() {
    const char* test = g_getenv("LEANMARK_TEST_PLACES");
    return core::PlacesFile(
        Updates().rules.values != update::UpdateValues::UserSettings,
        test != nullptr ? test : "",
        std::filesystem::path(g_get_user_state_dir()) / "leanmark" / "places.txt");
}

}  // namespace

void LinuxApp::ConfigureUpdateCheck(const UpdateOptions& options) {
    UpdateState& state = Updates();
    const char* script = g_getenv("LEANMARK_TEST_SCRIPT");
    state.testScript = script != nullptr && script[0] != '\0';
    const bool updateHook =
        options.endpoint.has_value() || options.now.has_value() || options.store.has_value();
    state.trace = state.testScript || updateHook;
    // Test mode: a smoke test or any test hook (core/UpdateCheck.h).
    state.rules = update::RulesForLaunch(options.smokeTest, state.testScript || updateHook,
                                         options.endpoint.has_value(), options.store.has_value());
    state.endpoint = options.endpoint;
    state.now = options.now;
    state.store = options.store;
    ReadUpdateValues(true);
}

void LinuxApp::SendUpdateCheckState() {
    if (webView_ == nullptr || !readerReady_) {
        return;
    }
    SendJson(std::string("{\"type\":\"updateCheck\",\"available\":true,\"enabled\":") +
             (Updates().enabled ? "true" : "false") + "}");
}

void LinuxApp::SendUpdate() {
    const UpdateState& state = Updates();
    if (webView_ == nullptr || !readerReady_ ||
        !update::ShowsNotice(state.enabled, state.found, state.dismissed)) {
        return;
    }
    // The .deb and a build from source show the release page button.
    SendJson(update::UpdateMessageJson(*state.found, update::InstallSource::Unknown));
}

void LinuxApp::BroadcastUpdateCheckState() {
    for (LinuxApp* window : Updates().windows) {
        window->SendUpdateCheckState();
    }
}

void LinuxApp::BroadcastUpdate() {
    for (LinuxApp* window : Updates().windows) {
        window->SendUpdate();
    }
}

// The choice is the same in every window. Turned off, the check shows
// nothing, not even a release it found earlier in this session.
void LinuxApp::SetUpdateCheck(bool enabled) {
    UpdateState& state = Updates();
    state.enabled = enabled;
    if (!enabled) {
        state.found.reset();
        ++state.generation;
    }
    if (!SaveUpdateCheck()) {
        // Not saved: the box shows the stored choice, which is what the
        // next launch will do.
        ReadUpdateValues(false);
    }
    BroadcastUpdateCheckState();
    MaybeCheckForUpdate();
}

// At most one request a day, and only when the user turned the check on,
// after the first page is shown, never in a smoke test, and in test mode
// only against a local --update-check-url. Just before deciding, the choice
// and the time are read again from the store, so another LeanMark process
// that turned the check off or checked today is heeded. The time is saved
// before the request starts, so a failed or slow check still counts, and
// when it cannot be saved there is no check. The request runs on a worker
// thread with a total deadline; the answer comes back on the main loop.
// A process checks once at most: a window left open does not check again.
void LinuxApp::MaybeCheckForUpdate() {
    UpdateState& state = Updates();
    if (!state.rules.mayCheck || !state.enabled || !state.pageShown || state.started ||
        !CurrentVersion()) {
        return;
    }
    const bool wasEnabled = state.enabled;
    ReadUpdateValues(false);
    if (state.enabled != wasEnabled) {
        BroadcastUpdateCheckState();
    }
    const std::int64_t now =
        state.now ? *state.now : static_cast<std::int64_t>(std::time(nullptr));
    if (!state.enabled || !update::CheckIsDue(now, state.lastCheck)) {
        return;
    }
    state.lastCheck = now;
    if (!SaveUpdateCheckTime()) {
        TraceUpdate("not-started time-not-saved");
        return;
    }
    state.started = true;
    TraceUpdate("started");
    auto* url = new std::string(
        state.endpoint ? "http://127.0.0.1:" + std::to_string(state.endpoint->port) +
                             state.endpoint->path
                       : std::string(update::kUrl));
    state.cancel = g_cancellable_new();
    GTask* task = g_task_new(nullptr, state.cancel, OnUpdateFinished,
                             GUINT_TO_POINTER(state.generation));
    g_task_set_task_data(task, url, [](gpointer data) {
        delete static_cast<std::string*>(data);
    });
    g_task_run_in_thread(task, OnUpdateRequest);
    g_object_unref(task);
    // A total deadline: whatever the stage, the request ends by then.
    state.deadline = g_timeout_add_seconds(update::kTimeoutSeconds, [](gpointer) -> gboolean {
        UpdateState& current = Updates();
        current.deadline = 0;
        if (current.cancel != nullptr) {
            g_cancellable_cancel(current.cancel);
        }
        return G_SOURCE_REMOVE;
    }, nullptr);
}

// Runs on a worker thread. libsoup, the HTTP library WebKitGTK already
// loads, sends one GET with a fixed User-Agent and Accept header: no cookie
// jar, no cache, no redirect followed. Reading stops once the answer passes
// kMaximumResponseBytes, and such an answer is dropped.
void LinuxApp::OnUpdateRequest(GTask* task, gpointer, gpointer data, GCancellable* cancel) {
    const auto* url = static_cast<const std::string*>(data);
    SoupSession* session = soup_session_new_with_options(
        "user-agent", update::kUserAgent, "timeout", update::kTimeoutSeconds, nullptr);
    SoupMessage* message = soup_message_new("GET", url->c_str());
    std::string* body = nullptr;
    if (message != nullptr) {
        soup_message_add_flags(message, SOUP_MESSAGE_NO_REDIRECT);
        soup_message_headers_replace(
            soup_message_get_request_headers(message), "Accept", update::kAccept);
        GError* error = nullptr;
        GInputStream* stream = soup_session_send(session, message, cancel, &error);
        if (stream != nullptr && soup_message_get_status(message) == SOUP_STATUS_OK) {
            auto text = std::make_unique<std::string>();
            char buffer[16384];
            bool complete = false;
            for (;;) {
                const gssize read =
                    g_input_stream_read(stream, buffer, sizeof(buffer), cancel, &error);
                if (read <= 0) {
                    complete = read == 0;
                    break;
                }
                if (text->size() + static_cast<std::size_t>(read) >
                    update::kMaximumResponseBytes) {
                    break;
                }
                text->append(buffer, static_cast<std::size_t>(read));
            }
            if (complete) {
                body = text.release();
            }
        }
        if (stream != nullptr) {
            g_input_stream_close(stream, nullptr, nullptr);
            g_object_unref(stream);
        }
        g_clear_error(&error);
        g_object_unref(message);
    }
    g_object_unref(session);
    g_task_return_pointer(task, body, [](gpointer value) {
        delete static_cast<std::string*>(value);
    });
}

void LinuxApp::OnUpdateFinished(GObject*, GAsyncResult* result, gpointer data) {
    std::unique_ptr<std::string> body(
        static_cast<std::string*>(g_task_propagate_pointer(G_TASK(result), nullptr)));
    UpdateState& state = Updates();
    if (state.deadline != 0) {
        g_source_remove(state.deadline);
        state.deadline = 0;
    }
    g_clear_object(&state.cancel);
    FinishUpdateCheck(body.get(), GPOINTER_TO_UINT(data));
}

// Offline, rate limited, an error status, JSON that is not a newer release,
// or a check the user turned off meanwhile: nothing is shown.
void LinuxApp::FinishUpdateCheck(const std::string* body, unsigned generation) {
    UpdateState& state = Updates();
    const auto current = CurrentVersion();
    const auto found =
        body != nullptr && current ? update::NewerRelease(*body, *current) : std::nullopt;
    TraceUpdate("finished found=" + (found ? update::VersionString(*found) : std::string("none")));
    // A check the user turned off while it was in flight keeps nothing, even
    // when it was turned on again before the answer came.
    if (!found || !update::KeepsAnswer(state.enabled, generation, state.generation)) {
        return;
    }
    state.found = found;
    BroadcastUpdate();
}

// The release page is built from the version this process found; the page
// only names it.
void LinuxApp::OpenRelease(std::string_view version) {
    const UpdateState& state = Updates();
    const auto asked = update::ParseVersion(version);
    if (!state.found || !asked || !update::SameVersion(*asked, *state.found)) {
        return;
    }
    GError* error = nullptr;
    if (!g_app_info_launch_default_for_uri(
            update::ReleaseUrl(*state.found).c_str(), nullptr, &error)) {
        g_clear_error(&error);
        SendStatus("Linux could not open that link.", "error");
    }
}

// Dismissing hides that version for good, in every window; a later version
// shows again.
void LinuxApp::DismissUpdate(std::string_view version) {
    UpdateState& state = Updates();
    const auto asked = update::ParseVersion(version);
    if (!state.found || !asked || !update::SameVersion(*asked, *state.found)) {
        return;
    }
    state.dismissed = update::VersionString(*state.found);
    state.found.reset();
    SaveUpdateDismissed();
    for (LinuxApp* window : state.windows) {
        if (window->webView_ != nullptr && window->readerReady_) {
            window->SendJson("{\"type\":\"update\",\"version\":\"\"}");
        }
    }
}

// LEANMARK_TEST_SCRIPT names a script the host runs in the page after each
// "ready". A test hook, inert unless set: it lets tests/linux/
// linux_update_check.py press the page's buttons. The script reports back
// with "test|..." messages, which the host prints as LEANMARK_TEST lines.
void LinuxApp::RunTestScript() {
    const char* path = g_getenv("LEANMARK_TEST_SCRIPT");
    char* contents = nullptr;
    gsize length = 0;
    if (path == nullptr || !g_file_get_contents(path, &contents, &length, nullptr)) {
        std::printf("LEANMARK_TEST script-unreadable\n");
        std::fflush(stdout);
        return;
    }
    webkit_web_view_evaluate_javascript(
        webView_, contents, static_cast<gssize>(length), nullptr, kReaderUrl, nullptr,
        nullptr, nullptr);
    g_free(contents);
}

std::string LinuxApp::ThemeName() const {
    return core::ThemeName(theme_);
}

void LinuxApp::UpdateTitle() {
    const std::string fileName = DisplayPath(document_.path.filename());
    const std::string title =
        fileName.empty() ? "LeanMark" : fileName + " — LeanMark";
    gtk_window_set_title(GTK_WINDOW(window_), title.c_str());
}

void LinuxApp::StartSmokeProbe() {
    if (smokeComplete_ || smokeTimeout_ != 0) {
        return;
    }
    static constexpr char kProbe[] = R"JS(
(function () {
  var attempts = 0;
  // When the document has a figure, expand it and close it again: the viewer
  // must fit it and put it back where it was.
  function viewerWorks() {
    if (!document.querySelector("#article .figure-frame[data-expandable]")) {
      return true;
    }
    if (!window.LeanMarkTest.openViewer(0)) {
      return false;
    }
    var state = window.LeanMarkTest.viewerState();
    var moved = !!document.querySelector("#viewerCanvas > svg, #viewerCanvas > img");
    document.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", bubbles: true, cancelable: true
    }));
    return !!state && state.mode === "fit" && state.scale > 0 && moved &&
      document.getElementById("figureViewer").hidden &&
      !document.querySelector(".viewer-placeholder");
  }
  // With LEANMARK_SMOKE_SETTINGS ("width,zoom,theme"), the page must show
  // the saved settings; then it picks Full width and zooms in through the
  // settings panel, and the host saves both (tests/linux/Test-LinuxSettings.sh).
  function settingsWork(done) {
    var expected = window.__leanmarkSmokeSettings;
    if (!expected) {
      done(true);
      return;
    }
    var parts = expected.split(",");
    var root = document.documentElement;
    if (root.dataset.width !== parts[0] || root.dataset.zoom !== parts[1] ||
        (root.dataset.theme || "system") !== parts[2]) {
      done(false);
      return;
    }
    var before = root.dataset.zoom;
    document.querySelector('input[name="settings-width"][value="full"]').click();
    document.getElementById("settingsZoomIn").click();
    var waited = 0;
    (function wait() {
      if (root.dataset.width === "full" && root.dataset.zoom !== before) {
        themeWork(done);
        return;
      }
      waited += 1;
      if (waited > 50) {
        done(false);
        return;
      }
      window.setTimeout(wait, 100);
    }());
  }
  // The outline highlight on this engine: the first entry is current at the
  // top, a heading just above the reading line makes its entry current, the
  // current entry stays in view at the end, and its colours come from each
  // theme's tokens. The page is zoomed out just enough for the outline column
  // to show. The macOS host runs the same steps; keep the two in step.
  window.__leanmarkOutlineProbe = window.__leanmarkOutlineProbe || (function () {
    var step = 0;
    var chosen = 0;
    var zoom = 100;
    var result = "";
    // A slow runner can take a few frames to update the page, so each step
    // waits up to 15 polls for its condition before it fails.
    var waited = 0;
    function retry(message) {
      waited += 1;
      return waited > 15 ? finish(message) : "pending";
    }
    function links() {
      return Array.prototype.slice.call(document.querySelectorAll("#outlineList a"));
    }
    function current() {
      return links().filter(function (link) {
        return link.getAttribute("aria-current") === "location";
      });
    }
    function readingLine() {
      var top = document.querySelector(".chrome").getBoundingClientRect().bottom;
      return top + Math.max(48, (window.innerHeight - top) * 0.25);
    }
    function heading(link) {
      return document.getElementById(
        decodeURIComponent(link.getAttribute("href").slice(1)));
    }
    function finish(outcome) {
      window.LeanMarkHost.receive({ type: "zoom", percent: zoom });
      window.scrollTo(0, 0);
      result = outcome;
      return result;
    }
    return function () {
      if (result) {
        return result;
      }
      var all = links();
      if (all.length < 2) {
        result = "none";
        return result;
      }
      var now = current();
      if (step === 0) {
        zoom = Number(document.documentElement.dataset.zoom) || 100;
        window.LeanMarkHost.receive({ type: "zoom",
          percent: Math.min(100, Math.floor(window.innerWidth / 1200 * 100)) });
        window.scrollTo(0, 0);
        step = 1;
        return "pending";
      }
      if (step === 1) {
        if (getComputedStyle(document.getElementById("outline")).display === "none") {
          return retry("failed: the outline is not shown");
        }
        if (now.length !== 1 || now[0] !== all[0]) {
          return retry("failed: the first entry is not current at the top");
        }
        waited = 0;
        chosen = Math.floor(all.length / 2);
        window.scrollBy(0,
          heading(all[chosen]).getBoundingClientRect().top - (readingLine() - 4));
        step = 2;
        return "pending";
      }
      if (step === 2) {
        if (now.length !== 1 || now[0] !== all[chosen]) {
          return retry("failed: entry " + chosen + " is not current after scrolling to it");
        }
        // An outline taller than its column brings the entry a third of the way down.
        var outline = document.getElementById("outline");
        var frame = outline.getBoundingClientRect();
        var offset = now[0].getBoundingClientRect().top - frame.top;
        if (outline.scrollTop > 0 && Math.abs(offset - frame.height / 3) > 6) {
          return retry("failed: entry " + chosen + " sits " + Math.round(offset) +
            " px down the outline, not a third of " + Math.round(frame.height));
        }
        waited = 0;
        window.scrollTo(0, document.documentElement.scrollHeight);
        step = 3;
        return "pending";
      }
      var box = document.getElementById("outline").getBoundingClientRect();
      var rect = now.length === 1 ? now[0].getBoundingClientRect() : null;
      if (!rect || rect.top < box.top - 1 || rect.bottom > box.bottom + 1) {
        return retry("failed: the current entry is not kept in view at the end");
      }
      var root = document.documentElement;
      var saved = root.getAttribute("data-theme");
      var sample = document.createElement("span");
      sample.style.cssText = "color: var(--text-primary); " +
        "background-color: var(--surface-muted); border-left: 2px solid var(--link)";
      now[0].parentNode.appendChild(sample);
      var wrong = ["system", "light", "dark", "dim", "dusk"].filter(function (theme) {
        if (theme === "system") {
          root.removeAttribute("data-theme");
        } else {
          root.setAttribute("data-theme", theme);
        }
        var link = getComputedStyle(now[0]);
        var tokens = getComputedStyle(sample);
        return link.color !== tokens.color ||
          link.backgroundColor !== tokens.backgroundColor ||
          link.boxShadow.indexOf(tokens.borderLeftColor) < 0 ||
          Number(link.fontWeight) !== 400;
      });
      sample.remove();
      if (saved === null) {
        root.removeAttribute("data-theme");
      } else {
        root.setAttribute("data-theme", saved);
      }
      return finish(wrong.length
        ? "failed: the highlight look is wrong in " + wrong.join(", ")
        : "ok");
    };
  }());
  function outlineWorks(done) {
    (function next() {
      var state = window.__leanmarkOutlineProbe();
      if (state === "pending") {
        window.setTimeout(next, 150);
        return;
      }
      done(state === "ok" || state === "none", state);
    }());
  }
  // The host saves a theme the page chose and does not send it back: the
  // page already shows it, and an answer would draw every diagram again.
  // Here the page posts Dim without showing it, so an answer would show.
  function themeWork(done) {
    var root = document.documentElement;
    var shown = root.dataset.theme || "system";
    window.webkit.messageHandlers.leanmark.postMessage("theme|dim");
    window.setTimeout(function () {
      done((root.dataset.theme || "system") === shown);
    }, 600);
  }
  // A document with math must reach KaTeX through the app scheme allowlist:
  // the formulas render and a KaTeX font loads. Without math there is
  // nothing to check.
  function mathWorks(done) {
    var equations = document.querySelectorAll("#article x-equation").length;
    if (!equations) {
      done(true, "none");
      return;
    }
    var tries = 0;
    (function next() {
      var state = document.documentElement.dataset.mathState;
      if (state !== "ready" && state !== "failed" && tries++ < 60) {
        window.setTimeout(next, 100);
        return;
      }
      var rendered = document.querySelectorAll(
        "#article x-equation .katex").length;
      document.fonts.ready.then(function () {
        var fonts = Array.from(document.fonts).filter(function (font) {
          return font.family.indexOf("KaTeX") >= 0 && font.status === "loaded";
        }).length;
        done(state === "ready" && rendered === equations && fonts > 0,
          state + " " + rendered + "/" + equations + " fonts " + fonts);
      });
    }());
  }
  // A document with tagged code must reach highlight.js through the app
  // scheme allowlist. Whether a block gets colours depends on its language
  // (the reader smoke test checks that); here highlight.js has to load.
  function codeWorks(done) {
    var blocks = Array.from(document.querySelectorAll(
      '#article pre > code[class*="language-"]')).filter(function (code) {
        return !/(^|\s)language-(text|txt|plain|plaintext)(\s|$)/i.test(code.className);
      });
    if (!blocks.length) {
      done(true, "none");
      return;
    }
    var tries = 0;
    (function next() {
      var state = document.documentElement.dataset.codeState;
      if (state !== "ready" && state !== "failed" && tries++ < 60) {
        window.setTimeout(next, 100);
        return;
      }
      var coloured = document.querySelectorAll(
        '#article pre > code[class*="language-"] span[class^="hljs-"]').length;
      done(state === "ready" && !!window.hljs, state + " spans " + coloured);
    }());
  }
  // The first code block's copy button must get the host's answer: the host
  // writes the clipboard and the page marks the button. The block is made
  // 100,000 characters long first, far past the limit for other messages.
  // One button serves every block; the pointer brings it to the block's top
  // right corner, and the block itself gets no element. The button is 28 px
  // and 8 px in from the corner, times the zoom a settings test leaves.
  function copyCodeWorks(done) {
    var pre = document.querySelector("#article pre");
    var buttons = document.querySelectorAll(".copy-code");
    if (!pre) {
      done(true, "none");
      return;
    }
    if (buttons.length !== 1 ||
        document.querySelector("#article .copy-code, #article .code-block")) {
      done(false, buttons.length + " buttons");
      return;
    }
    var button = buttons[0];
    pre.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    var block = pre.getBoundingClientRect();
    var rect = button.getBoundingClientRect();
    var inset = 8 * rect.width / 28;
    if (Math.abs(block.right - rect.right - inset) > 1 ||
        Math.abs(rect.top - block.top - inset) > 1) {
      done(false, "placed " + (block.right - rect.right) + "," + (rect.top - block.top));
      return;
    }
    pre.querySelector(":scope > code").textContent =
      new Array(100001).join("x") + "\n";
    button.click();
    var tries = 0;
    (function next() {
      if (button.hasAttribute("data-copied")) {
        done(true, "copied");
      } else if (tries++ < 30) {
        window.setTimeout(next, 100);
      } else {
        done(false, "no answer");
      }
    }());
  }

  function inspect() {
    attempts += 1;
    var ready = document.documentElement.dataset.renderState === "ready";
    if (ready && document.querySelector("#article h1")) {
      if (!viewerWorks()) {
        window.webkit.messageHandlers.leanmark.postMessage("smoke-failed");
        return;
      }
      settingsWork(function (ok) {
        if (!ok) {
          window.webkit.messageHandlers.leanmark.postMessage("smoke-failed");
          return;
        }
        outlineWorks(function (outlineOk, state) {
          if (!outlineOk) {
            window.webkit.messageHandlers.leanmark.postMessage(
              "smoke-failed|Outline: " + state);
            return;
          }
          mathWorks(function (mathOk, mathState) {
            if (!mathOk) {
              window.webkit.messageHandlers.leanmark.postMessage(
                "smoke-failed|Math: " + mathState);
              return;
            }
            codeWorks(function (codeOk, codeState) {
              if (!codeOk) {
                window.webkit.messageHandlers.leanmark.postMessage(
                  "smoke-failed|Code: " + codeState);
                return;
              }
              copyCodeWorks(function (copyOk, copyState) {
                window.webkit.messageHandlers.leanmark.postMessage(
                  copyOk ? "smoke-ok" : "smoke-failed|Code copy: " + copyState);
              });
            });
          });
        });
      });
      return;
    }
    if (attempts >= 100) {
      window.webkit.messageHandlers.leanmark.postMessage("smoke-failed");
      return;
    }
    window.setTimeout(inspect, 100);
  }
  inspect();
}());
)JS";
    const char* settings = g_getenv("LEANMARK_SMOKE_SETTINGS");
    std::string probe = "window.__leanmarkSmokeSettings = ";
    if (settings != nullptr) {
        probe += '"';
        probe += core::EscapeJsonString(settings);
        probe += '"';
    } else {
        probe += "null";
    }
    probe += ";\n";
    probe += kProbe;
    webkit_web_view_evaluate_javascript(
        webView_,
        probe.c_str(),
        static_cast<gssize>(probe.size()),
        nullptr,
        kReaderUrl,
        nullptr,
        nullptr,
        nullptr);
    smokeTimeout_ = g_timeout_add_seconds(15, OnSmokeTimeout, this);
}

void LinuxApp::CompleteSmoke(bool success, std::string_view reason) {
    if (smokeComplete_) {
        return;
    }
    smokeComplete_ = true;
    if (smokeTimeout_ != 0) {
        g_source_remove(smokeTimeout_);
        smokeTimeout_ = 0;
    }
    if (smokeExitCode_ != nullptr) {
        *smokeExitCode_ = success ? 0 : 1;
    }
    if (success) {
        g_message("%.*s", static_cast<int>(reason.size()), reason.data());
    } else {
        g_warning("%.*s", static_cast<int>(reason.size()), reason.data());
    }
    g_application_quit(G_APPLICATION(application_));
}

void LinuxApp::HandleAppScheme(WebKitURISchemeRequest* request) {
    if (webkit_uri_scheme_request_get_web_view(request) != webView_) {
        FinishSchemeError(request, G_IO_ERROR_PERMISSION_DENIED, "Wrong view.");
        return;
    }
    std::string path;
    if (!DecodeUriPath(
            webkit_uri_scheme_request_get_uri(request),
            kAppScheme,
            kAppHost,
            &path) ||
        path.empty() || path.front() != '/') {
        FinishSchemeError(request, G_IO_ERROR_INVALID_ARGUMENT, "Invalid URI.");
        return;
    }

    const std::string relative = path.substr(1);
    const auto contentType = AppAssetContentType(relative);
    if (!contentType) {
        FinishSchemeError(request, G_IO_ERROR_NOT_FOUND, "Resource not found.");
        return;
    }
    FinishFileRequest(
        request,
        assetRoot_ / std::filesystem::path(relative),
        *contentType,
        core::kMaximumDocumentBytes);
}

void LinuxApp::HandleDocumentScheme(WebKitURISchemeRequest* request) {
    if (webkit_uri_scheme_request_get_web_view(request) != webView_ ||
        !document_.ok || document_.directory.empty()) {
        FinishSchemeError(
            request, G_IO_ERROR_PERMISSION_DENIED, "Document assets unavailable.");
        return;
    }

    std::string path;
    if (!DecodeUriPath(
            webkit_uri_scheme_request_get_uri(request),
            kDocumentScheme,
            kDocumentHost,
            &path) ||
        path.size() < 2 || path.front() != '/') {
        FinishSchemeError(request, G_IO_ERROR_INVALID_ARGUMENT, "Invalid URI.");
        return;
    }

    const std::filesystem::path relative(path.substr(1));
    if (relative.is_absolute() || relative.has_root_name() ||
        relative.has_root_directory()) {
        FinishSchemeError(
            request, G_IO_ERROR_PERMISSION_DENIED, "Absolute paths are blocked.");
        return;
    }
    const auto candidate = document_.directory / relative;
    const auto contentType = ImageContentType(candidate);
    if (!contentType ||
        !core::IsPathWithin(document_.directory, candidate)) {
        FinishSchemeError(
            request, G_IO_ERROR_PERMISSION_DENIED, "Document path is blocked.");
        return;
    }
    FinishFileRequest(request, candidate, *contentType, kMaximumImageBytes);
}

void LinuxApp::OnWindowFinalized(gpointer data, GObject*) {
    auto* app = static_cast<LinuxApp*>(data);
    app->window_ = nullptr;
    app->webView_ = nullptr;
    delete app;
}

void LinuxApp::OnAppScheme(
    WebKitURISchemeRequest* request,
    gpointer data) {
    static_cast<LinuxApp*>(data)->HandleAppScheme(request);
}

void LinuxApp::OnDocumentScheme(
    WebKitURISchemeRequest* request,
    gpointer data) {
    static_cast<LinuxApp*>(data)->HandleDocumentScheme(request);
}

void LinuxApp::OnScriptMessage(
    WebKitUserContentManager*,
    JSCValue* value,
    gpointer data) {
    auto* app = static_cast<LinuxApp*>(data);
    if (!jsc_value_is_string(value) || app->webView_ == nullptr ||
        g_strcmp0(webkit_web_view_get_uri(app->webView_), kReaderUrl) != 0) {
        return;
    }
    char* rawMessage = jsc_value_to_string(value);
    if (rawMessage == nullptr) {
        return;
    }
    const std::string message(rawMessage);
    g_free(rawMessage);
    // Only a code copy carries more than a short command.
    const std::size_t limit =
        message.rfind("copy-text|", 0) == 0 ? kCopyTextMaxBytes + 32 : 16384;
    if (message.size() <= limit) {
        app->HandleMessage(message);
    }
}

gboolean LinuxApp::OnDecidePolicy(
    WebKitWebView*,
    WebKitPolicyDecision* decision,
    WebKitPolicyDecisionType type,
    gpointer) {
    if (type == WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION) {
        webkit_policy_decision_ignore(decision);
        return TRUE;
    }
    if (type == WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION) {
        auto* navigation = WEBKIT_NAVIGATION_POLICY_DECISION(decision);
        WebKitNavigationAction* action =
            webkit_navigation_policy_decision_get_navigation_action(navigation);
        WebKitURIRequest* request = webkit_navigation_action_get_request(action);
        if (IsTrustedReaderUri(webkit_uri_request_get_uri(request))) {
            webkit_policy_decision_use(decision);
        } else {
            webkit_policy_decision_ignore(decision);
        }
        return TRUE;
    }
    if (type == WEBKIT_POLICY_DECISION_TYPE_RESPONSE) {
        auto* response = WEBKIT_RESPONSE_POLICY_DECISION(decision);
        if (webkit_response_policy_decision_is_mime_type_supported(response)) {
            webkit_policy_decision_use(decision);
        } else {
            webkit_policy_decision_ignore(decision);
        }
        return TRUE;
    }
    return FALSE;
}

GtkWidget* LinuxApp::OnCreateWebView(
    WebKitWebView*,
    WebKitNavigationAction*,
    gpointer) {
    return nullptr;
}

gboolean LinuxApp::OnPermissionRequest(
    WebKitWebView*,
    WebKitPermissionRequest* request,
    gpointer) {
    webkit_permission_request_deny(request);
    return TRUE;
}

gboolean LinuxApp::OnQueryPermissionState(
    WebKitWebView*,
    WebKitPermissionStateQuery* query,
    gpointer) {
    webkit_permission_state_query_finish(
        query, WEBKIT_PERMISSION_STATE_DENIED);
    return TRUE;
}

void LinuxApp::OnDownloadStarted(
    WebKitNetworkSession*,
    WebKitDownload* download,
    gpointer) {
    webkit_download_cancel(download);
}

gboolean LinuxApp::OnScriptDialog(
    WebKitWebView*,
    WebKitScriptDialog* dialog,
    gpointer) {
    webkit_script_dialog_close(dialog);
    return TRUE;
}

gboolean LinuxApp::OnRunFileChooser(
    WebKitWebView*,
    WebKitFileChooserRequest* request,
    gpointer) {
    webkit_file_chooser_request_cancel(request);
    return TRUE;
}

gboolean LinuxApp::OnEnterFullscreen(WebKitWebView*, gpointer) {
    return TRUE;
}

gboolean LinuxApp::OnPrint(
    WebKitWebView*,
    WebKitPrintOperation*,
    gpointer) {
    return TRUE;
}

void LinuxApp::OnOpenDialogFinished(
    GObject* source,
    GAsyncResult* result,
    gpointer data) {
    auto* window = GTK_WIDGET(data);
    auto* app = static_cast<LinuxApp*>(
        g_object_get_data(G_OBJECT(window), kInstanceDataKey));
    GError* error = nullptr;
    GFile* file = gtk_file_dialog_open_finish(
        GTK_FILE_DIALOG(source), result, &error);
    if (file != nullptr && app != nullptr) {
        char* path = g_file_get_path(file);
        if (path != nullptr) {
            app->OpenDocument(std::filesystem::path(path));
            g_free(path);
        } else {
            app->SendStatus("LeanMark can open local files only.", "warning");
        }
        g_object_unref(file);
    }
    g_clear_error(&error);
    g_object_unref(source);
    g_object_unref(window);
}

// Only drags from other applications are taken. A drag that starts inside the
// page, such as a link to a local file, has a GdkDrag in this process; it goes
// on to WebKit as before, so a dropped link cannot open what a click on it
// would refuse. Otherwise this is the default check: a shared action and a
// file list among the formats.
gboolean LinuxApp::OnAcceptDrop(
    GtkDropTarget* target,
    GdkDrop* drop,
    gpointer) {
    if (gdk_drop_get_drag(drop) != nullptr) {
        return FALSE;
    }
    if ((gdk_drop_get_actions(drop) & gtk_drop_target_get_actions(target)) == 0) {
        return FALSE;
    }
    return gdk_content_formats_match_gtype(
               gtk_drop_target_get_formats(target),
               gdk_drop_get_formats(drop)) != G_TYPE_INVALID;
}

// The first dropped Markdown file opens in this window, as the Open dialog
// does; the others open in windows of their own, as they do from the command
// line. Other files are left out, and a drop with none keeps the document.
gboolean LinuxApp::OnFilesDropped(
    GtkDropTarget*,
    const GValue* value,
    double,
    double,
    gpointer data) {
    auto* app = static_cast<LinuxApp*>(data);
    if (!G_VALUE_HOLDS(value, GDK_TYPE_FILE_LIST)) {
        return FALSE;
    }
    GSList* files = gdk_file_list_get_files(
        static_cast<GdkFileList*>(g_value_get_boxed(value)));
    std::vector<std::filesystem::path> paths;
    bool skipped = false;
    bool unsupported = false;
    for (GSList* item = files;
         item != nullptr && paths.size() < kMaximumForwardedPaths;
         item = item->next) {
        char* path = g_file_get_path(G_FILE(item->data));
        if (path == nullptr) {
            skipped = true;
            continue;
        }
        std::filesystem::path dropped(path);
        g_free(path);
        if (!core::IsSupportedMarkdownPath(dropped)) {
            unsupported = true;
            continue;
        }
        paths.push_back(std::move(dropped));
    }
    g_slist_free(files);
    if (paths.empty()) {
        if (unsupported) {
            app->SendStatus(
                "LeanMark opens .md, .markdown, .mdown, and .mkd files.",
                "warning");
        } else if (skipped) {
            app->SendStatus("LeanMark can open local files only.", "warning");
        }
        return TRUE;
    }
    app->OpenDocument(paths.front());
    for (std::size_t index = 1; index < paths.size(); ++index) {
        Create(app->application_, paths[index], false, nullptr);
    }
    if (skipped) {
        app->SendStatus("LeanMark can open local files only.", "warning");
    }
    return TRUE;
}

void LinuxApp::OnDirectoryChanged(
    GFileMonitor*,
    GFile* file,
    GFile* otherFile,
    GFileMonitorEvent,
    gpointer data) {
    auto* app = static_cast<LinuxApp*>(data);
    const std::string expected = app->document_.path.filename().string();
    bool matches = false;
    for (GFile* candidate : {file, otherFile}) {
        if (candidate == nullptr) {
            continue;
        }
        char* basename = g_file_get_basename(candidate);
        if (basename != nullptr && expected == basename) {
            matches = true;
        }
        g_free(basename);
    }
    if (matches) {
        app->ScheduleReload();
    }
}

gboolean LinuxApp::OnReloadTimer(gpointer data) {
    auto* app = static_cast<LinuxApp*>(data);
    app->reloadTimer_ = 0;
    if (!app->document_.path.empty()) {
        app->OpenDocument(app->document_.path, true);
    }
    return G_SOURCE_REMOVE;
}

gboolean LinuxApp::OnSmokeTimeout(gpointer data) {
    auto* app = static_cast<LinuxApp*>(data);
    app->smokeTimeout_ = 0;
    app->CompleteSmoke(false, "Linux WebKit host smoke test timed out.");
    return G_SOURCE_REMOVE;
}

}  // namespace leanmark::linux_host
