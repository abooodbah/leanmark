#pragma once

#include <windows.h>
#include <wrl.h>

#include <cstdint>
#include <filesystem>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include <WebView2.h>

#include "Markdown.h"
#include "core/MarkdownCore.h"
#include "core/UpdateCheck.h"

// The update check's test hooks from the command line (core/UpdateCheck.h),
// inert unless given. Any --update-check-* argument, even one that is not
// valid, is a test hook and puts the launch in test mode.
struct UpdateTestOptions {
    std::optional<leanmark::update::LocalEndpoint> endpoint;  // --update-check-url
    std::optional<std::int64_t> now;                          // --update-check-now
    std::optional<std::string> store;                         // --update-check-store
    bool testHook = false;
};

// A string the host shows itself, such as a start-up error or the file
// dialog's title, in English, Simplified Chinese, Japanese and Russian.
struct NativeText {
    const wchar_t* english;
    const wchar_t* chinese;
    const wchar_t* japanese;
    const wchar_t* russian;
};

class LeanMarkApp {
public:
    // Shared with main.cpp, which hands a second launch's documents to the
    // running window instead of starting another browser process.
    static constexpr wchar_t kWindowClassName[] = L"LeanMark.Reader.Window";
    static constexpr ULONG_PTR kOpenDocumentsCopyData = 0x4C4D4B31;  // "LMK1"
    static constexpr std::size_t kMaximumForwardedPaths = 64;

    LeanMarkApp(std::vector<std::wstring> initialPaths, UpdateTestOptions updateOptions);
    int Run(HINSTANCE instance, int showCommand);

private:
    enum class OpenMode { NewTab, ReplaceActive };

    struct FileStamp {
        FILETIME writeTime = {};
        ULONGLONG size = 0;
        bool valid = false;
    };

    // A tab keeps only what the tab strip and the file watcher need. Rendered
    // HTML goes to the page and is dropped, and a background tab is read from
    // disk again when it is selected, so it costs a few hundred bytes.
    struct Tab {
        unsigned id = 0;
        std::wstring path;
        std::wstring directory;
        std::wstring fileName;
        unsigned host = 0;  // document host number, 0 while it has none
        bool ok = false;
        FileStamp loaded;
        FileStamp pending;
        ULONGLONG pendingSince = 0;
        bool missingReported = false;
        // Opened through a link to a heading: the next send of the document
        // leaves the remembered place out.
        bool atTop = false;
    };

    // Each folder with an open document gets its own host name, so a tab from
    // another folder needs no page reload and cannot read this one's images.
    struct DocumentHost {
        std::wstring directory;
        unsigned number = 0;
        unsigned tabs = 0;
    };

    static constexpr UINT_PTR kFilePollTimer = 1;
    static constexpr UINT kFilePollIntervalMs = 500;
    static constexpr UINT kOpenPendingMessage = WM_APP + 1;
    static constexpr UINT kRecreateWebViewMessage = WM_APP + 2;
    // The reader showed its first page: an update check may start.
    static constexpr UINT kUpdateCheckMessage = WM_APP + 3;
    // An update check finished: its answer is in updateResult_. The message
    // carries no pointer; it only signals.
    static constexpr UINT kUpdateFinishedMessage = WM_APP + 4;

    // What the request's worker thread hands back, shared with it so the
    // thread never touches the window object.
    struct UpdateResult {
        std::mutex mutex;
        bool ready = false;
        std::optional<std::string> body;  // a 200 answer
    };

    static FileStamp ReadStamp(const std::wstring& path);
    static bool SameStamp(const FileStamp& left, const FileStamp& right);

    static LRESULT CALLBACK WindowProcedure(
        HWND window, UINT message, WPARAM wParam, LPARAM lParam);
    LRESULT HandleWindowMessage(UINT message, WPARAM wParam, LPARAM lParam);

    bool CreateMainWindow(int showCommand);
    void InitializeWebView();
    void ConfigureWebView();
    void ResizeWebView();
    void NavigateToReader();
    void RecreateWebView();
    void HandleProcessFailed(COREWEBVIEW2_PROCESS_FAILED_KIND kind);
    void SetMinimized(bool minimized);

    bool ReceiveOpenRequest(const COPYDATASTRUCT* data);
    void OpenDocuments(const std::vector<std::wstring>& paths, bool atTop = false);
    void OpenInTab(const std::wstring& path, OpenMode mode, bool atTop = false);
    void ActivateTab(unsigned id);
    void CloseTab(unsigned id);
    void ShowActiveTab();
    void LoadTab(Tab& tab, bool automaticReload);
    Tab* FindTab(unsigned id);
    Tab* FindTabByPath(const std::wstring& path);
    Tab* ActiveTab();
    void AssignDocumentHost(Tab& tab);
    void ReleaseDocumentHost(Tab& tab);
    void HandleDocumentRequest(ICoreWebView2WebResourceRequestedEventArgs* arguments);

    void OpenDocumentDialog();
    void PollActiveTab();
    void UpdateTitle();

    void PostJson(std::string json);
    void SendTabs();
    void SendEmpty();
    void SendDocument(Tab& tab, leanmark::RenderedDocument&& document);
    void SendError(const Tab& tab, std::wstring_view message);
    void SendStatus(std::wstring_view message, const char* tone = "info");
    void SendCopyResult(unsigned long requestId, bool ok);
    void SendZoom();
    void ApplyZoom(double zoom);
    void HandleWebMessage(ICoreWebView2WebMessageReceivedEventArgs* arguments);
    void HandleLink(const std::wstring& href, OpenMode mode);
    void HandleCopySource(const std::wstring& arguments);
    void HandleCopyText(std::wstring_view arguments);

    // The remembered reading positions (docs/reading-positions.md). The file
    // is empty in a test launch that names none.
    std::filesystem::path PlacesFile() const;
    void HandlePlace(std::wstring_view arguments);
    void ForgetPlaces();

    // The optional update check (docs/update-check.md).
    void DetectInstallSource();
    void SendUpdate();
    void MaybeCheckForUpdate();
    void FinishUpdateCheck();
    void SetUpdateCheck(bool enabled);
    void OpenRelease(std::wstring_view version);
    void DismissUpdate(std::wstring_view version);
    // The update values live in the user's settings, a test store key, or
    // memory (core/UpdateCheck.h, test mode). Each is written alone, when it
    // changes, so another LeanMark process's newer value is not overwritten
    // with this one's stale copy; the general settings save never writes
    // them. ReadUpdateValues reads them from the store; it is false when the
    // store has none to read.
    const wchar_t* UpdateStoreKey() const;
    bool ReadUpdateValues(bool includeDismissed);
    bool WriteUpdateValue(const wchar_t* name, DWORD type, const void* data, DWORD bytes);
    bool SaveUpdateCheck();
    bool SaveUpdateCheckTime();
    bool SaveUpdateDismissed();

    void LoadSettings();
    void SaveSettings();
    void ApplyWindowTheme();
    bool EffectiveDarkTheme() const;
    leanmark::core::ThemeColor CanvasColor() const;
    const char* ThemeName() const;
    // "en", "zh-CN", "ja" or "ru": the saved choice, or the Windows display language.
    const char* InterfaceLanguage() const;
    const wchar_t* Text(const NativeText& text) const;

    HINSTANCE instance_ = nullptr;
    HWND window_ = nullptr;
    std::wstring executableDirectory_;
    std::vector<std::wstring> pendingPaths_;

    Microsoft::WRL::ComPtr<ICoreWebView2Environment> environment_;
    Microsoft::WRL::ComPtr<ICoreWebView2Controller> controller_;
    Microsoft::WRL::ComPtr<ICoreWebView2> webView_;

    std::vector<Tab> tabs_;
    std::vector<DocumentHost> documentHosts_;
    unsigned activeTab_ = 0;
    unsigned nextTabId_ = 1;
    unsigned nextHostNumber_ = 1;

    bool readerReady_ = false;
    bool minimized_ = false;
    bool themeChangedWhileMinimized_ = false;
    ULONGLONG recoveryWindowStart_ = 0;
    unsigned recoveriesInWindow_ = 0;

    leanmark::core::Theme theme_ = leanmark::core::Theme::System;
    double zoom_ = 1.0;
    leanmark::core::TextWidth width_ = leanmark::core::kDefaultTextWidth;
    leanmark::core::LanguageSetting language_ = leanmark::core::LanguageSetting::System;
    std::string systemLanguage_;

    // Update check: the build's version (from LeanMark.exe's own version
    // resource), where this copy came from (the Store has no check), the
    // saved choice (off unless the user turns it on), when the last check
    // started, the version the user dismissed, and what this session found.
    // In test mode the values never come from or go to the user's settings
    // (updateRules_): they use HKCU\Software\LeanMark-tests\<store>
    // (updateStoreKey_) or stay in memory.
    std::optional<leanmark::update::Version> version_;
    // At start-up only the package identity is asked (a Store install has
    // no check); the other install sources are probed when a notice is about
    // to be shown.
    leanmark::update::InstallSource installSource_ = leanmark::update::InstallSource::Unknown;
    bool installSourceProbed_ = false;
    leanmark::update::LaunchRules updateRules_;
    std::wstring updateStoreKey_;
    std::optional<leanmark::update::LocalEndpoint> updateEndpoint_;
    std::optional<std::int64_t> updateNow_;
    bool updateEnabled_ = false;
    std::int64_t updateLastCheck_ = 0;
    std::string updateDismissed_;
    std::optional<leanmark::update::Version> updateFound_;
    bool firstPageShown_ = false;
    bool updateStarted_ = false;
    // Moves on each time the user turns the check off; an answer to a
    // request started before that is dropped (update::KeepsAnswer).
    unsigned updateGeneration_ = 0;
    unsigned updateStartedGeneration_ = 0;
    std::shared_ptr<UpdateResult> updateResult_;
};
