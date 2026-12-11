#include <gtk/gtk.h>

#include <fcntl.h>
#include <unistd.h>

#include <filesystem>
#include <system_error>
#include <iostream>
#include <string>
#include <vector>

#include "LinuxApp.h"
#include "core/UpdateCheck.h"

namespace {

struct ApplicationState {
    std::vector<std::filesystem::path> documents;
    bool smokeTest = false;
    int smokeExitCode = 0;
    leanmark::linux_host::UpdateOptions update;
};

bool ParseArguments(
    int argc,
    char** argv,
    ApplicationState* state,
    bool* showHelp) {
    bool afterSeparator = false;
    for (int index = 1; index < argc; ++index) {
        const std::string argument(argv[index]);
        if (!afterSeparator && argument == "--") {
            afterSeparator = true;
            continue;
        }
        if (!afterSeparator && argument == "--help") {
            *showHelp = true;
            continue;
        }
        if (!afterSeparator && argument == "--smoke-test") {
            if (state->smokeTest || index + 1 >= argc) {
                std::cerr << "--smoke-test requires exactly one Markdown path.\n";
                return false;
            }
            state->smokeTest = true;
            state->documents.emplace_back(argv[++index]);
            continue;
        }
        // The update check's test hooks (core/UpdateCheck.h), inert unless
        // given. A wrong value stops the launch rather than reach GitHub.
        if (!afterSeparator && argument.rfind(leanmark::update::kTestUrlFlag, 0) == 0) {
            state->update.endpoint = leanmark::update::ParseTestUrlFlag(argument);
            if (!state->update.endpoint) {
                std::cerr << "--update-check-url accepts only http://127.0.0.1:PORT/PATH.\n";
                return false;
            }
            continue;
        }
        if (!afterSeparator && argument.rfind(leanmark::update::kTestNowFlag, 0) == 0) {
            state->update.now = leanmark::update::ParseTestNowFlag(argument);
            if (!state->update.now) {
                std::cerr << "--update-check-now needs whole seconds since 1970.\n";
                return false;
            }
            continue;
        }
        if (!afterSeparator && argument.rfind(leanmark::update::kTestStoreFlag, 0) == 0) {
            const auto store = leanmark::update::ParseTestStoreFlag(
                argument, leanmark::update::TestStoreKind::Path);
            if (!store) {
                std::cerr << "--update-check-store needs an absolute path.\n";
                return false;
            }
            state->update.store = std::filesystem::path(*store);
            continue;
        }
        if (!afterSeparator && !argument.empty() && argument.front() == '-') {
            std::cerr << "Unknown option: " << argument << '\n';
            return false;
        }
        state->documents.emplace_back(argument);
    }

    if (state->smokeTest && state->documents.size() != 1) {
        std::cerr << "--smoke-test accepts exactly one Markdown path.\n";
        return false;
    }
    return true;
}

// A test store must be a file of the test's own: never the user's settings
// file, and, when it exists, a key file. Anything else stops the launch.
bool TestStoreIsUsable(const std::filesystem::path& store) {
    const std::filesystem::path settings =
        std::filesystem::path(g_get_user_config_dir()) / "leanmark" / "settings.ini";
    std::error_code error;
    const auto storeName = std::filesystem::weakly_canonical(store, error);
    const auto settingsName = std::filesystem::weakly_canonical(settings, error);
    if (storeName == settingsName ||
        (std::filesystem::exists(store, error) && std::filesystem::exists(settings, error) &&
         std::filesystem::equivalent(store, settings, error))) {
        std::cerr << "--update-check-store must not be the user's settings file.\n";
        return false;
    }
    if (!std::filesystem::exists(store, error)) {
        return true;
    }
    GKeyFile* file = g_key_file_new();
    const bool keyFile = std::filesystem::is_regular_file(store, error) &&
                         g_key_file_load_from_file(file, store.c_str(), G_KEY_FILE_NONE, nullptr);
    g_key_file_unref(file);
    if (!keyFile) {
        std::cerr << "--update-check-store names a file that is not a key file.\n";
    }
    return keyFile;
}

void Activate(GtkApplication* application, gpointer data) {
    auto* state = static_cast<ApplicationState*>(data);
    state->update.smokeTest = state->smokeTest;
    leanmark::linux_host::LinuxApp::ConfigureUpdateCheck(state->update);
    if (state->documents.empty()) {
        leanmark::linux_host::LinuxApp::Create(
            application, {}, false, nullptr);
        return;
    }

    for (const auto& document : state->documents) {
        leanmark::linux_host::LinuxApp::Create(
            application,
            document,
            state->smokeTest,
            state->smokeTest ? &state->smokeExitCode : nullptr);
    }
}

// Gives the caller its prompt back at once: a terminal, `$(...)` or an AI
// agent's shell waits for this process and for every copy of its output.
// The reader goes on in a new session with its standard streams on
// /dev/null. Without a fork it simply stays in the foreground.
void DetachFromCaller() {
    const pid_t child = fork();
    if (child < 0) {
        return;
    }
    if (child > 0) {
        _exit(0);
    }
    setsid();
    const int null = open("/dev/null", O_RDWR);
    if (null >= 0) {
        dup2(null, STDIN_FILENO);
        dup2(null, STDOUT_FILENO);
        dup2(null, STDERR_FILENO);
        if (null > STDERR_FILENO) {
            close(null);
        }
    }
}

}  // namespace

int main(int argc, char** argv) {
    ApplicationState state;
    bool showHelp = false;
    if (!ParseArguments(argc, argv, &state, &showHelp) ||
        (state.update.store && !TestStoreIsUsable(*state.update.store))) {
        return 2;
    }
    if (showHelp) {
        std::cout
            << "Usage: leanmark [--] [MARKDOWN ...]\n"
            << "       leanmark --smoke-test MARKDOWN\n";
        return 0;
    }

    // A smoke test and the update check's test hooks report to their caller
    // on its pipe, and an AppImage's files are mounted only while the
    // process it started is running.
    const bool testLaunch = state.smokeTest || state.update.endpoint ||
                            state.update.now || state.update.store ||
                            g_getenv("LEANMARK_TEST_SCRIPT") != nullptr;
    if (!testLaunch && g_getenv("APPIMAGE") == nullptr) {
        DetachFromCaller();
    }

    auto* application = gtk_application_new(
        "io.github.abooodbah.leanmark",
        G_APPLICATION_NON_UNIQUE);
    g_signal_connect(application, "activate", G_CALLBACK(Activate), &state);

    // LeanMark owns its file argument parsing so dash-prefixed paths remain
    // available after `--` and GTK never interprets document names as options.
    char* applicationArguments[] = {argv[0], nullptr};
    const int applicationStatus =
        g_application_run(G_APPLICATION(application), 1, applicationArguments);
    g_object_unref(application);

    return state.smokeExitCode != 0 ? state.smokeExitCode : applicationStatus;
}
