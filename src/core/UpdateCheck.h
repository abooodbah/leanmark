// The optional update check: whether a check may run and is due, what the
// GitHub releases API answered, which release page to open, and how a
// package manager install updates. Header only and free of platform calls,
// so every host shares it and tests/linux/CoreTests.cpp checks it. Each host
// makes the request itself, with the platform's own HTTP stack, only when
// the user has turned the check on (docs/update-check.md). The design is
// LeanDoc's; the differences are listed in docs/update-check.md.
#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

#include "core/HostJson.h"

namespace leanmark::update {

// The one request a check makes: GET https://api.github.com<kPath>, with these
// headers and nothing else (no cookies, no document data, no identifiers).
constexpr const char* kHost = "api.github.com";
constexpr const char* kPath = "/repos/abooodbah/leanmark/releases/latest";
constexpr const char* kUrl = "https://api.github.com/repos/abooodbah/leanmark/releases/latest";
constexpr const char* kUserAgent = "LeanMark-update-check";
constexpr const char* kAccept = "application/vnd.github+json";
// At most one request in this many seconds.
constexpr std::int64_t kIntervalSeconds = 24 * 60 * 60;
// A larger answer is not read.
constexpr std::size_t kMaximumResponseBytes = 1024 * 1024;
// A request that has not finished by then, counted from its start, is given
// up: a total deadline, not an idle time-out.
constexpr unsigned kTimeoutSeconds = 30;

struct Version {
    unsigned major = 0;
    unsigned minor = 0;
    unsigned patch = 0;
};

// "1.2.3" or "v1.2.3": three whole numbers of one to five digits, without
// leading zeros. Anything else (a pre-release suffix, four parts, a space)
// is not a version.
inline std::optional<Version> ParseVersion(std::string_view text) {
    if (!text.empty() && (text.front() == 'v' || text.front() == 'V')) {
        text.remove_prefix(1);
    }
    std::array<unsigned, 3> parts{};
    std::size_t part = 0;
    std::size_t digits = 0;
    unsigned value = 0;
    for (std::size_t index = 0; index <= text.size(); ++index) {
        if (index == text.size() || text[index] == '.') {
            if (digits == 0 || part >= parts.size()) {
                return std::nullopt;
            }
            parts[part++] = value;
            digits = 0;
            value = 0;
            continue;
        }
        const char character = text[index];
        if (character < '0' || character > '9' || digits == 5 ||
            (digits == 1 && value == 0)) {
            return std::nullopt;
        }
        value = value * 10 + static_cast<unsigned>(character - '0');
        ++digits;
    }
    if (part != parts.size()) {
        return std::nullopt;
    }
    return Version{parts[0], parts[1], parts[2]};
}

// Compared as numbers, part by part: 0.10.0 is newer than 0.9.0.
inline bool IsNewer(const Version& candidate, const Version& current) {
    if (candidate.major != current.major) {
        return candidate.major > current.major;
    }
    if (candidate.minor != current.minor) {
        return candidate.minor > current.minor;
    }
    return candidate.patch > current.patch;
}

inline std::string VersionString(const Version& version) {
    return std::to_string(version.major) + "." + std::to_string(version.minor) + "." +
           std::to_string(version.patch);
}

inline bool SameVersion(const Version& left, const Version& right) {
    return left.major == right.major && left.minor == right.minor && left.patch == right.patch;
}

// The release page, built from the parsed numbers only. A URL from the
// answer is never opened.
inline std::string ReleaseUrl(const Version& version) {
    return "https://github.com/abooodbah/leanmark/releases/tag/v" + VersionString(version);
}

// The Windows host's version: the product version of LeanMark.exe's own
// VERSIONINFO resource (src/LeanMark.rc), which CI checks against
// package.json. `data` is the RT_VERSION resource as LoadResource gives it;
// its VS_FIXEDFILEINFO starts with 0xFEEF04BD on a 4-byte boundary, and
// dwProductVersionMS and dwProductVersionLS follow four and five DWORDs
// later. Reading the resource directly needs no version.dll.
inline std::optional<Version> VersionFromResource(const unsigned char* data, std::size_t size) {
    const auto dword = [data](std::size_t offset) {
        return static_cast<std::uint32_t>(data[offset]) |
               (static_cast<std::uint32_t>(data[offset + 1]) << 8) |
               (static_cast<std::uint32_t>(data[offset + 2]) << 16) |
               (static_cast<std::uint32_t>(data[offset + 3]) << 24);
    };
    constexpr std::uint32_t kSignature = 0xFEEF04BD;
    constexpr std::size_t kFixedInfoBytes = 13 * 4;
    for (std::size_t offset = 0; data != nullptr && offset < 256 && offset + kFixedInfoBytes <= size;
         offset += 4) {
        if (dword(offset) != kSignature) {
            continue;
        }
        const std::uint32_t high = dword(offset + 16);
        const std::uint32_t low = dword(offset + 20);
        return Version{high >> 16, high & 0xFFFF, low >> 16};
    }
    return std::nullopt;
}

// Whether a check is due at `now` (seconds since 1970) when the last one
// started at `last` (0 for never). A clock set back by more than a day
// makes a check due again, so a wrong date cannot stop the check for good.
inline bool CheckIsDue(std::int64_t now, std::int64_t last) {
    if (last <= 0) {
        return true;
    }
    return now - last >= kIntervalSeconds || last - now >= kIntervalSeconds;
}

// The newer release in the answer to GET <kUrl>, or nothing: for an answer
// that is not a JSON object, one without a valid tag_name, a draft or a
// pre-release, and a release that is not newer than `current`.
inline std::optional<Version> NewerRelease(std::string_view body, const Version& current) {
    if (body.size() > kMaximumResponseBytes) {
        return std::nullopt;
    }
    host_json::Object release;
    if (!host_json::Parser(body).ParseObjectDocument(release)) {
        return std::nullopt;
    }
    for (const char* flag : {"draft", "prerelease"}) {
        const auto found = release.find(flag);
        if (found == release.end() || found->second.kind != host_json::Value::Kind::Bool ||
            found->second.boolean) {
            return std::nullopt;
        }
    }
    const auto tag = host_json::GetString(release, "tag_name");
    if (!tag) {
        return std::nullopt;
    }
    const auto version = ParseVersion(*tag);
    if (!version || !IsNewer(*version, current)) {
        return std::nullopt;
    }
    return version;
}

// Where LeanMark was installed from, as far as it can be told for certain.
// Only the Store, winget, Scoop, and Chocolatey are told apart; anything
// else (the ZIP, install.ps1, the .deb, the macOS ZIP, Homebrew) is Unknown.
enum class InstallSource { Unknown, Store, Winget, Scoop, ScoopGlobal, Chocolatey };

// In a Store (MSIX) install the check does not exist: no setting and no
// request. The Store updates the app.
inline bool CheckAvailable(InstallSource source) {
    return source != InstallSource::Store;
}

// The command that updates a package manager install, shown instead of the
// release page button. Empty when the source is not known for certain. A
// global Scoop install needs --global (scoop update's own help:
// "-g, --global  Update a globally installed app").
inline const char* UpgradeCommand(InstallSource source) {
    switch (source) {
        case InstallSource::Winget:
            return "winget upgrade abooodbah.LeanMark";
        case InstallSource::Scoop:
            return "scoop update leanmark";
        case InstallSource::ScoopGlobal:
            return "scoop update leanmark --global";
        case InstallSource::Chocolatey:
            return "choco upgrade leanmark -y";
        default:
            return "";
    }
}

inline char LowerAscii(char character) {
    return character >= 'A' && character <= 'Z' ? static_cast<char>(character - 'A' + 'a')
                                                 : character;
}

// `path` with forward slashes turned into backslashes and ASCII lower case,
// so Windows paths compare as Windows compares them.
inline std::string FoldWindowsPath(std::string_view path) {
    std::string folded(path);
    for (char& character : folded) {
        character = character == '/' ? '\\' : LowerAscii(character);
    }
    return folded;
}

inline bool StartsWith(std::string_view text, std::string_view prefix) {
    return text.size() >= prefix.size() && text.compare(0, prefix.size(), prefix) == 0;
}

// What the Windows host knows about where its executable came from: the
// executable's full path (UTF-8), winget's, Chocolatey's and Scoop's roots
// from the environment (empty when unset), whether those package managers'
// own marker files exist, and whether the process has a package identity.
struct WindowsInstall {
    bool packaged = false;
    std::string executable;
    std::string localAppData;            // %LOCALAPPDATA%
    std::string programFiles;            // %ProgramFiles%
    std::string chocolateyRoot;          // %ChocolateyInstall%
    bool chocolateyPackageFile = false;  // <root>\lib\leanmark\leanmark.nupkg exists
    std::string scoopRoot;               // %SCOOP%, or %USERPROFILE%\scoop
    std::string scoopGlobalRoot;         // %SCOOP_GLOBAL%, or %ProgramData%\scoop
    bool scoopManifestFile = false;      // Scoop's manifest.json exists beside the executable
};

// Whether `executable` is under `root`\`below`, compared as Windows does.
inline bool UnderFolder(std::string_view executable, std::string_view root,
                        std::string_view below) {
    if (root.empty()) {
        return false;
    }
    std::string prefix = FoldWindowsPath(root);
    if (prefix.back() != '\\') {
        prefix += '\\';
    }
    return StartsWith(FoldWindowsPath(executable), prefix + FoldWindowsPath(below));
}

// The executable's folder under <root>\apps\leanmark\, as Scoop installs it.
inline bool UnderScoopApp(std::string_view executable, std::string_view root) {
    return UnderFolder(executable, root, "apps\\leanmark\\");
}

inline InstallSource ClassifyWindowsInstall(const WindowsInstall& install) {
    if (install.packaged) {
        return InstallSource::Store;
    }
    const std::string executable = FoldWindowsPath(install.executable);
    // winget extracts a portable ZIP to
    // %LOCALAPPDATA%\Microsoft\WinGet\Packages\<id>_<source>, or to
    // %ProgramFiles%\WinGet\Packages\<id>_<source> for a machine-wide
    // install; the folder name elsewhere in a path is not enough.
    if (UnderFolder(install.executable, install.localAppData,
                    "Microsoft\\WinGet\\Packages\\abooodbah.LeanMark_") ||
        UnderFolder(install.executable, install.programFiles,
                    "WinGet\\Packages\\abooodbah.LeanMark_")) {
        return InstallSource::Winget;
    }
    if (!install.chocolateyRoot.empty() && install.chocolateyPackageFile) {
        std::string prefix = FoldWindowsPath(install.chocolateyRoot);
        if (prefix.back() != '\\') {
            prefix += '\\';
        }
        if (StartsWith(executable, prefix + "lib\\leanmark\\")) {
            return InstallSource::Chocolatey;
        }
    }
    // A global Scoop install is updated with --global.
    if (install.scoopManifestFile && UnderScoopApp(install.executable, install.scoopRoot)) {
        return InstallSource::Scoop;
    }
    if (install.scoopManifestFile && UnderScoopApp(install.executable, install.scoopGlobalRoot)) {
        return InstallSource::ScoopGlobal;
    }
    return InstallSource::Unknown;
}

// A package identity query answers 0 (ERROR_SUCCESS) or 122
// (ERROR_INSUFFICIENT_BUFFER) for a packaged process and 15700
// (APPMODEL_ERROR_NO_PACKAGE) for one without a package. Anything else is
// read as unpackaged too, which keeps the setting where it cannot be told.
inline bool IsPackagedResult(long result) {
    return result == 0 || result == 122;
}

// Whether the reader is shown a notice: only while the check is on, for a
// version this launch found that the user has not dismissed. A check that
// was turned off while its request was in flight keeps nothing, so `found`
// is empty then.
inline bool ShowsNotice(bool enabled, const std::optional<Version>& found,
                        std::string_view dismissed) {
    return enabled && found && VersionString(*found) != dismissed;
}

// Whether a finished check may keep its answer: only while the check is on
// and has not been turned off since the request started. Turning the check
// off moves `generation` on, so an answer from before that, even if the
// check was turned on again meanwhile, is dropped.
inline bool KeepsAnswer(bool enabled, unsigned startedGeneration, unsigned generation) {
    return enabled && startedGeneration == generation;
}

// The update message for the reader: the version, and the upgrade command
// when the install source is known.
inline std::string UpdateMessageJson(const Version& version, InstallSource source) {
    std::string json = "{\"type\":\"update\",\"version\":\"" + VersionString(version) + "\"";
    const std::string command = UpgradeCommand(source);
    if (!command.empty()) {
        json += ",\"command\":\"" + command + "\"";
    }
    json += "}";
    return json;
}

// Test hooks, inert unless given, on every host:
//   --update-check-url=http://127.0.0.1:PORT/PATH  ask this local address
//                                                   instead of kUrl
//   --update-check-now=SECONDS                     read the clock as this
//                                                   time (seconds since 1970)
//   --update-check-store=VALUE                     keep the update values in
//                                                   this test store
constexpr std::string_view kTestUrlFlag = "--update-check-url=";
constexpr std::string_view kTestNowFlag = "--update-check-now=";
constexpr std::string_view kTestStoreFlag = "--update-check-store=";

// The address a test hook may point the check at instead of kUrl: plain
// HTTP to 127.0.0.1 only, with a port and a path. Returns the port and the
// path, or nothing for any other address.
struct LocalEndpoint {
    unsigned port = 0;
    std::string path;
};

inline std::optional<LocalEndpoint> ParseTestEndpoint(std::string_view url) {
    constexpr std::string_view kPrefix = "http://127.0.0.1:";
    if (!StartsWith(url, kPrefix)) {
        return std::nullopt;
    }
    url.remove_prefix(kPrefix.size());
    const std::size_t slash = url.find('/');
    if (slash == std::string_view::npos || slash == 0 || slash > 5) {
        return std::nullopt;
    }
    unsigned port = 0;
    for (std::size_t index = 0; index < slash; ++index) {
        if (url[index] < '0' || url[index] > '9') {
            return std::nullopt;
        }
        port = port * 10 + static_cast<unsigned>(url[index] - '0');
    }
    const std::string_view path = url.substr(slash);
    if (port == 0 || port > 65535 || path.size() > 256) {
        return std::nullopt;
    }
    for (const char character : path) {
        if (character <= ' ' || character >= 0x7f || character == '"' || character == '\\') {
            return std::nullopt;
        }
    }
    return LocalEndpoint{port, std::string(path)};
}

inline std::optional<LocalEndpoint> ParseTestUrlFlag(std::string_view argument) {
    if (!StartsWith(argument, kTestUrlFlag)) {
        return std::nullopt;
    }
    return ParseTestEndpoint(argument.substr(kTestUrlFlag.size()));
}

inline std::optional<std::int64_t> ParseTestNowFlag(std::string_view argument) {
    if (!StartsWith(argument, kTestNowFlag)) {
        return std::nullopt;
    }
    const std::string_view digits = argument.substr(kTestNowFlag.size());
    if (digits.empty() || digits.size() > 12) {
        return std::nullopt;
    }
    std::int64_t value = 0;
    for (const char digit : digits) {
        if (digit < '0' || digit > '9') {
            return std::nullopt;
        }
        value = value * 10 + (digit - '0');
    }
    return value;
}

// Where a launch keeps the update values (the setting, the time of the last
// check, the dismissed version).
enum class UpdateValues {
    UserSettings,  // the user's own settings
    TestStore,     // the store named by --update-check-store
    Memory,        // nowhere: they start off and are forgotten on exit
};

struct LaunchRules {
    bool mayCheck = false;
    UpdateValues values = UpdateValues::UserSettings;
};

// A launch is in test mode when it is a smoke test or has any test hook:
// LEANMARK_TEST_DEVTOOLS_PORT (Windows), LEANMARK_TEST_SCRIPT (Linux), or
// any --update-check-* flag (`testHook` covers all of them). In test mode
// the update values are never read from or written to the user's own
// settings: they come from and go to --update-check-store when it is given,
// and stay in memory otherwise. A check runs in test mode only when
// --update-check-url names a test server on 127.0.0.1, and never in a smoke
// test, so a test never reaches GitHub or moves the user's saved check time.
inline LaunchRules RulesForLaunch(bool smokeTest, bool testHook, bool testAddress,
                                  bool testStore) {
    const bool testMode = smokeTest || testHook || testAddress || testStore;
    LaunchRules rules;
    rules.mayCheck = !smokeTest && (!testMode || testAddress);
    rules.values = !testMode   ? UpdateValues::UserSettings
                   : testStore ? UpdateValues::TestStore
                               : UpdateValues::Memory;
    return rules;
}

// The value of --update-check-store. On Windows and macOS it is a name of 1
// to 64 characters from A-Z a-z 0-9 . _ - (the key
// HKCU\Software\LeanMark-tests\<name> on Windows, a defaults suite on
// macOS, which must not be `ownName`, the app's own bundle identifier). On
// Linux it is an absolute path to a key file with an [Updates] group.
enum class TestStoreKind { Name, Path };

inline bool IsTestStoreName(std::string_view name, std::string_view ownName = {}) {
    if (name.empty() || name.size() > 64 ||
        name.find_first_not_of('.') == std::string_view::npos) {
        return false;
    }
    for (const char character : name) {
        const bool allowed = (character >= 'A' && character <= 'Z') ||
                             (character >= 'a' && character <= 'z') ||
                             (character >= '0' && character <= '9') || character == '.' ||
                             character == '_' || character == '-';
        if (!allowed) {
            return false;
        }
    }
    if (!ownName.empty() && name.size() == ownName.size()) {
        bool same = true;
        for (std::size_t index = 0; index < name.size(); ++index) {
            same = same && LowerAscii(name[index]) == LowerAscii(ownName[index]);
        }
        if (same) {
            return false;
        }
    }
    return true;
}

inline std::optional<std::string> ParseTestStoreFlag(std::string_view argument,
                                                     TestStoreKind kind,
                                                     std::string_view ownName = {}) {
    if (!StartsWith(argument, kTestStoreFlag)) {
        return std::nullopt;
    }
    const std::string_view value = argument.substr(kTestStoreFlag.size());
    if (kind == TestStoreKind::Path) {
        if (value.size() < 2 || value.front() != '/' || value.size() > 4096 ||
            value.find('\0') != std::string_view::npos) {
            return std::nullopt;
        }
        return std::string(value);
    }
    if (!IsTestStoreName(value, ownName)) {
        return std::nullopt;
    }
    return std::string(value);
}

}  // namespace leanmark::update
