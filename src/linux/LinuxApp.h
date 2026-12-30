#pragma once

#include <gtk/gtk.h>
#include <webkit/webkit.h>

#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>
#include <string_view>

#include "core/MarkdownCore.h"
#include "core/UpdateCheck.h"

namespace leanmark::linux_host {

// How the update check runs in this process (docs/update-check.md): the
// test hooks from the command line, inert unless given.
struct UpdateOptions {
    bool smokeTest = false;
    // --update-check-url, --update-check-now, --update-check-store.
    std::optional<update::LocalEndpoint> endpoint;
    std::optional<std::int64_t> now;
    std::optional<std::filesystem::path> store;
};

class LinuxApp final {
public:
    static LinuxApp* Create(
        GtkApplication* application,
        std::filesystem::path initialPath,
        bool smokeTest,
        int* smokeExitCode);

    // Once per process, before the first window: the update check is per
    // process, so one window's check serves every window.
    static void ConfigureUpdateCheck(const UpdateOptions& options);

    LinuxApp(const LinuxApp&) = delete;
    LinuxApp& operator=(const LinuxApp&) = delete;

private:

    LinuxApp(
        GtkApplication* application,
        std::filesystem::path initialPath,
        bool smokeTest,
        int* smokeExitCode);
    ~LinuxApp();

    void Initialize();
    void ConfigureWebView();
    void NavigateToReader();

    void OpenDocument(
        const std::filesystem::path& path,
        bool automaticReload = false,
        bool atTop = false);
    void OpenDocumentDialog();
    void WatchDocument();
    void ScheduleReload();
    void SendCurrentView();
    void SendStatus(
        std::string_view message,
        std::string_view tone = "info");
    void SendJson(std::string json);
    void SendZoom();
    void ApplyZoom(double zoom, bool announce);
    void HandleMessage(std::string_view message);
    void HandleLink(std::string_view href);
    void CopySource(std::string_view arguments);
    void CopyText(std::string_view arguments);
    void SendCopyResult(long long requestId, bool ok);

    void LoadSettings();
    void SaveSettings() const;

    // The optional update check (docs/update-check.md). Its state is shared
    // by every window of the process; these act on it.
    void SendUpdateCheckState();
    void SendUpdate();
    static void MaybeCheckForUpdate();
    static void FinishUpdateCheck(const std::string* body, unsigned generation);
    static void BroadcastUpdateCheckState();
    static void BroadcastUpdate();
    void OpenRelease(std::string_view version);
    static void DismissUpdate(std::string_view version);
    static void SetUpdateCheck(bool enabled);
    static void OnUpdateRequest(
        GTask* task,
        gpointer source,
        gpointer data,
        GCancellable* cancel);
    static void OnUpdateFinished(
        GObject* source,
        GAsyncResult* result,
        gpointer data);

    // LEANMARK_TEST_SCRIPT: a test hook that runs a script in the page.
    void RunTestScript();
    std::string ThemeName() const;
    void UpdateTitle();

    void StartSmokeProbe();
    void CompleteSmoke(bool success, std::string_view reason);

    void HandleAppScheme(WebKitURISchemeRequest* request);
    void HandleDocumentScheme(WebKitURISchemeRequest* request);

    static void OnWindowFinalized(gpointer data, GObject* object);
    static void OnAppScheme(
        WebKitURISchemeRequest* request,
        gpointer data);
    static void OnDocumentScheme(
        WebKitURISchemeRequest* request,
        gpointer data);
    static void OnScriptMessage(
        WebKitUserContentManager* manager,
        JSCValue* value,
        gpointer data);
    static gboolean OnDecidePolicy(
        WebKitWebView* view,
        WebKitPolicyDecision* decision,
        WebKitPolicyDecisionType type,
        gpointer data);
    static GtkWidget* OnCreateWebView(
        WebKitWebView* view,
        WebKitNavigationAction* action,
        gpointer data);
    static gboolean OnPermissionRequest(
        WebKitWebView* view,
        WebKitPermissionRequest* request,
        gpointer data);
    static gboolean OnQueryPermissionState(
        WebKitWebView* view,
        WebKitPermissionStateQuery* query,
        gpointer data);
    static void OnDownloadStarted(
        WebKitNetworkSession* session,
        WebKitDownload* download,
        gpointer data);
    static gboolean OnScriptDialog(
        WebKitWebView* view,
        WebKitScriptDialog* dialog,
        gpointer data);
    static gboolean OnRunFileChooser(
        WebKitWebView* view,
        WebKitFileChooserRequest* request,
        gpointer data);
    static gboolean OnEnterFullscreen(WebKitWebView* view, gpointer data);
    static gboolean OnPrint(
        WebKitWebView* view,
        WebKitPrintOperation* operation,
        gpointer data);
    static void OnOpenDialogFinished(
        GObject* source,
        GAsyncResult* result,
        gpointer data);
    static gboolean OnAcceptDrop(
        GtkDropTarget* target,
        GdkDrop* drop,
        gpointer data);
    static gboolean OnFilesDropped(
        GtkDropTarget* target,
        const GValue* value,
        double x,
        double y,
        gpointer data);
    static void OnDirectoryChanged(
        GFileMonitor* monitor,
        GFile* file,
        GFile* otherFile,
        GFileMonitorEvent event,
        gpointer data);
    static gboolean OnReloadTimer(gpointer data);
    static gboolean OnSmokeTimeout(gpointer data);

    GtkApplication* application_ = nullptr;
    GtkWidget* window_ = nullptr;
    WebKitWebView* webView_ = nullptr;
    WebKitWebContext* webContext_ = nullptr;
    WebKitNetworkSession* networkSession_ = nullptr;
    WebKitUserContentManager* contentManager_ = nullptr;

    std::filesystem::path initialPath_;
    std::filesystem::path assetRoot_;
    core::FileRenderResult document_;
    GFileMonitor* directoryMonitor_ = nullptr;
    guint reloadTimer_ = 0;

    core::Theme theme_ = core::Theme::System;
    double zoom_ = core::kDefaultZoom;
    core::TextWidth width_ = core::kDefaultTextWidth;
    // The page holds the rendered document once it is sent, so the host drops
    // its copy of the HTML and renders the file again if the page reloads.
    bool htmlReleased_ = false;
    bool readerReady_ = false;
    bool directOpenError_ = false;
    // Opened through a link to a heading: the remembered place does not apply.
    bool openAtTop_ = false;
    bool smokeTest_ = false;
    bool smokeComplete_ = false;
    int* smokeExitCode_ = nullptr;
    guint smokeTimeout_ = 0;
};

}  // namespace leanmark::linux_host
