#import "LMAppDelegate.h"

#import "LMDocument.h"
#import "LMDocumentWindowController.h"

#include "core/Places.h"
#include "core/UpdateCheck.h"

#include <cstdio>
#include <cstdlib>
#include <ctime>
#include <filesystem>
#include <optional>
#include <string>

namespace {

NSString *const LMUpdateCheckKey = @"LeanMarkUpdateCheck";
NSString *const LMUpdateCheckLastKey = @"LeanMarkUpdateCheckLast";
NSString *const LMUpdateDismissedKey = @"LeanMarkUpdateDismissed";

std::string UTF8(NSString *text) {
    const char *utf8 = text.UTF8String;
    return utf8 != nullptr ? utf8 : "";
}

NSMenuItem *MenuItem(NSString *title, SEL action, NSString *keyEquivalent,
                     id target) {
    NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:title
                                                 action:action
                                          keyEquivalent:keyEquivalent];
    item.target = target;
    return item;
}

}  // namespace

@interface LMAppDelegate () <NSURLSessionDataDelegate> {
    BOOL _smokeTesting;
    NSString *_smokePath;
    NSArray<NSString *> *_commandLinePaths;
    // Update check state for this process.
    std::optional<leanmark::update::LocalEndpoint> _updateEndpoint;
    std::optional<std::int64_t> _updateNow;
    BOOL _firstPageShown;
    BOOL _updateStarted;
    NSString *_updateFound;
    // Test mode (core/UpdateCheck.h): the update values come from and go to
    // the user's defaults, a test suite (--update-check-store), or nowhere.
    BOOL _updateTestHook;
    NSString *_updateStoreName;
    leanmark::update::LaunchRules _updateRules;
    NSUserDefaults *_updateDefaults;
    // The persistent domain the values are read from: the app's own, or the
    // test suite. Never the launch arguments' domain.
    NSString *_updateDomain;
    // Moves on each time the user turns the check off; an answer to a
    // request started before that is dropped (update::KeepsAnswer).
    unsigned _updateGeneration;
    // The generation the request in flight started in.
    unsigned _requestGeneration;
    BOOL _updateEnabled;
    std::int64_t _updateLastCheck;
    NSString *_updateDismissed;
    // The answer so far; touched only on the session's delegate queue.
    NSMutableData *_updateBody;
}
@end

@implementation LMAppDelegate

- (instancetype)init {
    self = [super init];
    if (self != nil) {
        _updateDismissed = @"";
        [self parseCommandLine];
        if (self.testScriptPath != nil) {
            _updateTestHook = YES;
            // After a kill macOS opens the last windows again. A test launch
            // shows only the document it names.
            [NSUserDefaults.standardUserDefaults
                registerDefaults:@{@"ApplePersistenceIgnoreState" : @YES}];
        }
        [self loadUpdateValues];
    }
    return self;
}

- (BOOL)smokeTesting {
    return _smokeTesting;
}

- (NSString *)testScriptPath {
    NSString *path = NSProcessInfo.processInfo.environment[@"LEANMARK_TEST_SCRIPT"];
    return path.length > 0 ? path : nil;
}

- (NSString *)placesPath {
    NSString *test = NSProcessInfo.processInfo.environment[@"LEANMARK_TEST_PLACES"];
    NSURL *support = [NSFileManager.defaultManager
        URLsForDirectory:NSApplicationSupportDirectory
               inDomains:NSUserDomainMask].firstObject;
    NSString *user = [support.path stringByAppendingPathComponent:@"LeanMark/places.txt"];
    const std::filesystem::path file = leanmark::core::PlacesFile(
        _updateRules.values != leanmark::update::UpdateValues::UserSettings,
        test.length > 0 ? test.fileSystemRepresentation : "",
        user != nil ? user.fileSystemRepresentation : "");
    return file.empty() ? nil : [NSFileManager.defaultManager
        stringWithFileSystemRepresentation:file.c_str() length:file.native().size()];
}

- (void)parseCommandLine {
    NSArray<NSString *> *arguments = NSProcessInfo.processInfo.arguments;
    NSMutableArray<NSString *> *paths = [NSMutableArray array];
    BOOL pathsOnly = NO;
    for (NSUInteger index = 1; index < arguments.count; ++index) {
        NSString *argument = arguments[index];
        if ([argument isEqualToString:@"--smoke-test"] && index + 1 < arguments.count) {
            _smokeTesting = YES;
            _smokePath = arguments[++index];
            continue;
        }
        if (!pathsOnly && [argument hasPrefix:@"--smoke-test"]) {
            // A mistyped smoke test is still test mode for the update check.
            _updateTestHook = YES;
            continue;
        }
        if ([argument isEqualToString:@"--"]) {
            pathsOnly = YES;
            continue;
        }
        if (!pathsOnly && [argument hasPrefix:@"--update-check-"]) {
            // Any of these, valid or not, is a test hook (core/UpdateCheck.h).
            _updateTestHook = YES;
            const std::string text = UTF8(argument);
            NSString *ownIdentifier = NSBundle.mainBundle.bundleIdentifier ?: @"";
            if (const auto endpoint = leanmark::update::ParseTestUrlFlag(text)) {
                _updateEndpoint = endpoint;
            } else if (const auto now = leanmark::update::ParseTestNowFlag(text)) {
                _updateNow = now;
            } else if (const auto store = leanmark::update::ParseTestStoreFlag(
                           text, leanmark::update::TestStoreKind::Name, UTF8(ownIdentifier))) {
                _updateStoreName = @(store->c_str());
            }
            continue;
        }
        if (pathsOnly || ![argument hasPrefix:@"-"]) {
            [paths addObject:argument];
        }
    }
    _commandLinePaths = [paths copy];
}

- (void)installMainMenu {
    NSMenu *mainMenu = [[NSMenu alloc] initWithTitle:@""];

    NSMenuItem *applicationRoot = [[NSMenuItem alloc] initWithTitle:@"LeanMark"
                                                            action:nil
                                                     keyEquivalent:@""];
    NSMenu *applicationMenu = [[NSMenu alloc] initWithTitle:@"LeanMark"];
    [applicationMenu addItem:MenuItem(@"About LeanMark",
                                      @selector(orderFrontStandardAboutPanel:), @"", NSApp)];
    [applicationMenu addItem:NSMenuItem.separatorItem];
    [applicationMenu addItem:MenuItem(@"Hide LeanMark", @selector(hide:), @"h", NSApp)];
    NSMenuItem *hideOthers = MenuItem(@"Hide Others", @selector(hideOtherApplications:),
                                      @"h", NSApp);
    hideOthers.keyEquivalentModifierMask =
        NSEventModifierFlagCommand | NSEventModifierFlagOption;
    [applicationMenu addItem:hideOthers];
    [applicationMenu addItem:MenuItem(@"Show All", @selector(unhideAllApplications:),
                                      @"", NSApp)];
    [applicationMenu addItem:NSMenuItem.separatorItem];
    [applicationMenu addItem:MenuItem(@"Settings and Shortcuts…", @selector(showSettings:),
                                      @",", self)];
    [applicationMenu addItem:NSMenuItem.separatorItem];
    NSMenuItem *services = [[NSMenuItem alloc] initWithTitle:@"Services"
                                                     action:nil
                                              keyEquivalent:@""];
    services.submenu = [[NSMenu alloc] initWithTitle:@"Services"];
    NSApp.servicesMenu = services.submenu;
    [applicationMenu insertItem:services atIndex:4];
    [applicationMenu addItem:NSMenuItem.separatorItem];
    [applicationMenu addItem:MenuItem(@"Quit LeanMark", @selector(terminate:), @"q", NSApp)];
    applicationRoot.submenu = applicationMenu;
    [mainMenu addItem:applicationRoot];

    NSMenuItem *fileRoot = [[NSMenuItem alloc] initWithTitle:@"File"
                                                     action:nil
                                              keyEquivalent:@""];
    NSMenu *fileMenu = [[NSMenu alloc] initWithTitle:@"File"];
    [fileMenu addItem:MenuItem(@"Open…", @selector(openDocument:), @"o",
                               NSDocumentController.sharedDocumentController)];
    [fileMenu addItem:NSMenuItem.separatorItem];
    [fileMenu addItem:MenuItem(@"Close", @selector(performClose:), @"w", nil)];
    [fileMenu addItem:NSMenuItem.separatorItem];
    [fileMenu addItem:MenuItem(@"Print…", @selector(printActiveDocument:), @"p", self)];
    fileRoot.submenu = fileMenu;
    [mainMenu addItem:fileRoot];

    NSMenuItem *editRoot = [[NSMenuItem alloc] initWithTitle:@"Edit"
                                                     action:nil
                                              keyEquivalent:@""];
    NSMenu *editMenu = [[NSMenu alloc] initWithTitle:@"Edit"];
    [editMenu addItem:MenuItem(@"Copy", @selector(copy:), @"c", nil)];
    [editMenu addItem:MenuItem(@"Select All", @selector(selectAll:), @"a", nil)];
    [editMenu addItem:NSMenuItem.separatorItem];
    [editMenu addItem:MenuItem(@"Find…", @selector(focusFind:), @"f", self)];
    [editMenu addItem:MenuItem(@"Find Next", @selector(findNext:), @"g", self)];
    NSMenuItem *findPrevious =
        MenuItem(@"Find Previous", @selector(findPrevious:), @"g", self);
    findPrevious.keyEquivalentModifierMask =
        NSEventModifierFlagCommand | NSEventModifierFlagShift;
    [editMenu addItem:findPrevious];
    editRoot.submenu = editMenu;
    [mainMenu addItem:editRoot];

    NSMenuItem *viewRoot = [[NSMenuItem alloc] initWithTitle:@"View"
                                                     action:nil
                                              keyEquivalent:@""];
    NSMenu *viewMenu = [[NSMenu alloc] initWithTitle:@"View"];
    [viewMenu addItem:MenuItem(@"Reload", @selector(reloadActiveDocument:), @"r", self)];
    [viewMenu addItem:NSMenuItem.separatorItem];
    [viewMenu addItem:MenuItem(@"Actual Size", @selector(resetZoom:), @"0", self)];
    [viewMenu addItem:MenuItem(@"Zoom In", @selector(zoomIn:), @"+", self)];
    [viewMenu addItem:MenuItem(@"Zoom Out", @selector(zoomOut:), @"-", self)];
    [viewMenu addItem:NSMenuItem.separatorItem];
    NSMenuItem *theme = MenuItem(@"Cycle Theme", @selector(cycleTheme:), @"t", self);
    theme.keyEquivalentModifierMask =
        NSEventModifierFlagCommand | NSEventModifierFlagShift;
    [viewMenu addItem:theme];
    NSMenuItem *width = MenuItem(@"Cycle Text Width", @selector(cycleTextWidth:), @"l", self);
    width.keyEquivalentModifierMask =
        NSEventModifierFlagCommand | NSEventModifierFlagShift;
    [viewMenu addItem:width];
    viewRoot.submenu = viewMenu;
    [mainMenu addItem:viewRoot];

    NSMenuItem *windowRoot = [[NSMenuItem alloc] initWithTitle:@"Window"
                                                       action:nil
                                                keyEquivalent:@""];
    NSMenu *windowMenu = [[NSMenu alloc] initWithTitle:@"Window"];
    [windowMenu addItem:MenuItem(@"Minimize", @selector(performMiniaturize:), @"m", nil)];
    [windowMenu addItem:MenuItem(@"Zoom", @selector(performZoom:), @"", nil)];
    [windowMenu addItem:NSMenuItem.separatorItem];
    [windowMenu addItem:MenuItem(@"Bring All to Front", @selector(arrangeInFront:), @"", NSApp)];
    windowRoot.submenu = windowMenu;
    NSApp.windowsMenu = windowMenu;
    [mainMenu addItem:windowRoot];

    NSApp.mainMenu = mainMenu;
}

- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    (void)notification;
    if (_smokeTesting) {
        NSApp.activationPolicy = NSApplicationActivationPolicyAccessory;
        [self beginSmokeTest];
        return;
    }
    [NSApp activateIgnoringOtherApps:YES];

    if (_commandLinePaths.count > 0) {
        for (NSString *path in _commandLinePaths) {
            [self openURL:[NSURL fileURLWithPath:path]];
        }
        return;
    }

    dispatch_async(dispatch_get_main_queue(), ^{
      if (NSDocumentController.sharedDocumentController.documents.count == 0) {
          [self openWelcomeWindow];
      }
    });
}

- (void)application:(NSApplication *)application openURLs:(NSArray<NSURL *> *)URLs {
    (void)application;
    [self closeWelcomeDocuments];
    for (NSURL *URL in URLs) {
        [self openURL:URL];
    }
}

- (BOOL)applicationShouldHandleReopen:(NSApplication *)sender
                    hasVisibleWindows:(BOOL)flag {
    (void)sender;
    if (!flag) {
        NSArray<NSDocument *> *documents =
            NSDocumentController.sharedDocumentController.documents;
        if (documents.count == 0) {
            [self openWelcomeWindow];
        } else {
            for (NSDocument *document in documents) {
                [document showWindows];
            }
        }
    }
    return YES;
}

- (BOOL)applicationSupportsSecureRestorableState:(NSApplication *)app {
    (void)app;
    return YES;
}

- (void)openWelcomeWindow {
    LMDocument *document = [[LMDocument alloc] init];
    [NSDocumentController.sharedDocumentController addDocument:document];
    [document makeWindowControllers];
    [document showWindows];
}

- (void)closeWelcomeDocuments {
    for (NSDocument *document in
         [NSDocumentController.sharedDocumentController.documents copy]) {
        if ([document isKindOfClass:LMDocument.class] &&
            ![(LMDocument *)document hasSourceFile]) {
            [document close];
        }
    }
}

- (void)openURL:(NSURL *)URL {
    [NSDocumentController.sharedDocumentController
        openDocumentWithContentsOfURL:URL
                              display:YES
                    completionHandler:^(NSDocument *document, BOOL wasOpen,
                                        NSError *error) {
      (void)document;
      (void)wasOpen;
      if (error != nil) {
          [NSApp presentError:error];
          if (NSDocumentController.sharedDocumentController.documents.count == 0) {
              [self openWelcomeWindow];
          }
      }
    }];
}

- (LMDocumentWindowController *)activeReader {
    NSWindowController *controller = NSApp.keyWindow.windowController;
    return [controller isKindOfClass:LMDocumentWindowController.class]
        ? (LMDocumentWindowController *)controller
        : nil;
}

- (void)printActiveDocument:(id)sender {
    (void)sender;
    [[self activeReader] printDocument];
}

- (void)focusFind:(id)sender {
    (void)sender;
    [[self activeReader] focusFind];
}

- (void)findNext:(id)sender {
    (void)sender;
    [[self activeReader] findNext:NO];
}

- (void)findPrevious:(id)sender {
    (void)sender;
    [[self activeReader] findNext:YES];
}

- (void)reloadActiveDocument:(id)sender {
    (void)sender;
    [[self activeReader] reloadDocument];
}

- (void)resetZoom:(id)sender {
    (void)sender;
    [[self activeReader] zoomCommand:@"reset"];
}

- (void)zoomIn:(id)sender {
    (void)sender;
    [[self activeReader] zoomCommand:@"in"];
}

- (void)zoomOut:(id)sender {
    (void)sender;
    [[self activeReader] zoomCommand:@"out"];
}

- (void)cycleTheme:(id)sender {
    (void)sender;
    [[self activeReader] cycleTheme];
}

- (void)cycleTextWidth:(id)sender {
    (void)sender;
    [[self activeReader] widthCommand];
}

- (void)showSettings:(id)sender {
    (void)sender;
    [[self activeReader] settingsCommand];
}

- (BOOL)validateMenuItem:(NSMenuItem *)menuItem {
    SEL action = menuItem.action;
    if (action == @selector(printActiveDocument:) || action == @selector(focusFind:) ||
        action == @selector(findNext:) || action == @selector(findPrevious:) ||
        action == @selector(reloadActiveDocument:) || action == @selector(resetZoom:) ||
        action == @selector(zoomIn:) || action == @selector(zoomOut:) ||
        action == @selector(cycleTheme:) || action == @selector(cycleTextWidth:) ||
        action == @selector(showSettings:)) {
        return [self activeReader] != nil;
    }
    return YES;
}

- (void)beginSmokeTest {
    if (_smokePath.length == 0) {
        [self finishSmokeTest:NO detail:@"--smoke-test requires a Markdown path"];
        return;
    }
    NSURL *URL = [NSURL fileURLWithPath:_smokePath];
    [NSDocumentController.sharedDocumentController
        openDocumentWithContentsOfURL:URL
                              display:YES
                    completionHandler:^(NSDocument *document, BOOL wasOpen,
                                        NSError *error) {
      (void)wasOpen;
      if (error != nil || document == nil) {
          NSString *detail = error.localizedDescription;
          if (detail == nil) {
              detail = @"document did not open";
          }
          [self finishSmokeTest:NO detail:detail];
          return;
      }
      LMDocumentWindowController *controller =
          (LMDocumentWindowController *)document.windowControllers.firstObject;
      if (![controller isKindOfClass:LMDocumentWindowController.class]) {
          [self finishSmokeTest:NO detail:@"reader window was not created"];
          return;
      }
      [controller runSmokeCheckWithCompletion:^(BOOL success, NSString *detail) {
        [self finishSmokeTest:success detail:detail];
      }];
    }];
}

#pragma mark - Version and update check

- (nullable NSString *)buildVersion {
    id version = NSBundle.mainBundle.infoDictionary[@"CFBundleShortVersionString"];
    return [version isKindOfClass:NSString.class] &&
                   leanmark::update::ParseVersion(UTF8((NSString *)version))
               ? (NSString *)version
               : nil;
}

- (void)forEachReader:(void (^)(LMDocumentWindowController *reader))body {
    for (NSWindow *window in NSApp.windows) {
        id controller = window.windowController;
        if ([controller isKindOfClass:LMDocumentWindowController.class]) {
            body((LMDocumentWindowController *)controller);
        }
    }
}

// Test mode is a smoke test or any test hook; then the update values never
// come from or go to the user's own defaults.
- (void)loadUpdateValues {
    _updateRules = leanmark::update::RulesForLaunch(_smokeTesting, _updateTestHook,
                                                    _updateEndpoint.has_value(),
                                                    _updateStoreName != nil);
    NSString *ownDomain = NSBundle.mainBundle.bundleIdentifier;
    switch (_updateRules.values) {
        case leanmark::update::UpdateValues::UserSettings:
            _updateDefaults = ownDomain != nil ? NSUserDefaults.standardUserDefaults : nil;
            _updateDomain = ownDomain;
            break;
        case leanmark::update::UpdateValues::TestStore:
            _updateDefaults = [[NSUserDefaults alloc] initWithSuiteName:_updateStoreName];
            _updateDomain = _updateStoreName;
            break;
        case leanmark::update::UpdateValues::Memory:
            _updateDefaults = nil;
            _updateDomain = nil;
            break;
    }
    [self readUpdateValues:YES];
}

// Reads the values from the store's persistent domain only, so launch
// arguments such as -LeanMarkUpdateCheck YES cannot turn the check on.
- (void)readUpdateValues:(BOOL)includeDismissed {
    if (_updateDefaults == nil || _updateDomain == nil) {
        return;
    }
    NSDictionary *domain = [_updateDefaults persistentDomainForName:_updateDomain];
    id enabled = domain[LMUpdateCheckKey];
    _updateEnabled = [enabled isKindOfClass:NSNumber.class] && [enabled boolValue];
    id last = domain[LMUpdateCheckLastKey];
    _updateLastCheck = [last isKindOfClass:NSNumber.class] ? [last longLongValue] : 0;
    NSString *dismissed = domain[LMUpdateDismissedKey];
    if (includeDismissed && [dismissed isKindOfClass:NSString.class] &&
        leanmark::update::ParseVersion(UTF8(dismissed))) {
        _updateDismissed = dismissed;
    }
}

// Writes one value, the one that changed, so another LeanMark process's
// newer value is not overwritten with this one's stale copy. True when it is
// saved: read back from the store, or nothing to save in memory.
- (BOOL)saveUpdateValue:(id)value forKey:(NSString *)key {
    if (_updateDefaults == nil || _updateDomain == nil) {
        return _updateRules.values == leanmark::update::UpdateValues::Memory;
    }
    [_updateDefaults setObject:value forKey:key];
    return [[_updateDefaults persistentDomainForName:_updateDomain][key] isEqual:value];
}

- (BOOL)updateCheckEnabled {
    return _updateEnabled;
}

- (void)setUpdateCheckEnabled:(BOOL)enabled {
    _updateEnabled = enabled;
    if (!enabled) {
        // Turned off: nothing found earlier is kept or shown, and an answer
        // still on its way is dropped even if the check is turned on again.
        _updateFound = nil;
        ++_updateGeneration;
    }
    if (![self saveUpdateValue:@(enabled) forKey:LMUpdateCheckKey]) {
        [self readUpdateValues:NO];
    }
    // Every window shows the same choice: when it could not be saved, the
    // stored one, which is what the next launch will do.
    [self forEachReader:^(LMDocumentWindowController *reader) {
      [reader sendUpdateCheckState];
    }];
    [self maybeCheckForUpdate];
}

- (void)pageShown {
    _firstPageShown = YES;
    [self maybeCheckForUpdate];
}

- (nullable NSString *)pendingUpdateVersion {
    const auto found = _updateFound != nil ? leanmark::update::ParseVersion(UTF8(_updateFound))
                                           : std::nullopt;
    return leanmark::update::ShowsNotice(_updateEnabled, found, UTF8(_updateDismissed))
               ? _updateFound
               : nil;
}

// At most one request a day, and only when the user turned the check on,
// after the first page is shown, never in a smoke test, and in test mode
// only against a local --update-check-url. Just before deciding, the choice
// and the time are read again, so another LeanMark process that turned the
// check off or checked today is heeded. The time is saved before the
// request starts, so a failed or slow check still counts, and when it
// cannot be saved there is no check. NSURLSession runs it off the main
// thread: an ephemeral session with no cookies, no cache, and no redirect
// followed, a fixed User-Agent, Accept and Accept-Language header, and
// nothing else, within a total deadline. Reading stops once the answer
// passes kMaximumResponseBytes. A process checks once at most: a window
// left open does not check again.
- (void)maybeCheckForUpdate {
    if (!_updateRules.mayCheck || !_updateEnabled || !_firstPageShown || _updateStarted ||
        [self buildVersion] == nil) {
        return;
    }
    [self readUpdateValues:NO];
    if (!_updateEnabled) {
        [self forEachReader:^(LMDocumentWindowController *reader) {
          [reader sendUpdateCheckState];
        }];
        return;
    }
    const std::int64_t now =
        _updateNow ? *_updateNow : static_cast<std::int64_t>(std::time(nullptr));
    if (!leanmark::update::CheckIsDue(now, _updateLastCheck)) {
        return;
    }
    _updateLastCheck = now;
    if (![self saveUpdateValue:@(static_cast<long long>(now)) forKey:LMUpdateCheckLastKey]) {
        return;
    }
    _updateStarted = YES;
    _requestGeneration = _updateGeneration;
    NSString *address = _updateEndpoint
                            ? [NSString stringWithFormat:@"http://127.0.0.1:%u%s",
                                                         _updateEndpoint->port,
                                                         _updateEndpoint->path.c_str()]
                            : @(leanmark::update::kUrl);
    NSURL *URL = [NSURL URLWithString:address];
    if (URL == nil) {
        [self finishUpdateCheck:nil generation:_requestGeneration];
        return;
    }
    NSURLSessionConfiguration *configuration =
        NSURLSessionConfiguration.ephemeralSessionConfiguration;
    configuration.HTTPCookieAcceptPolicy = NSHTTPCookieAcceptPolicyNever;
    configuration.HTTPShouldSetCookies = NO;
    configuration.HTTPCookieStorage = nil;
    configuration.URLCache = nil;
    configuration.requestCachePolicy = NSURLRequestReloadIgnoringLocalCacheData;
    configuration.timeoutIntervalForRequest = leanmark::update::kTimeoutSeconds;
    configuration.timeoutIntervalForResource = leanmark::update::kTimeoutSeconds;
    NSURLSession *session = [NSURLSession sessionWithConfiguration:configuration
                                                          delegate:self
                                                     delegateQueue:nil];
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:URL];
    [request setValue:@(leanmark::update::kUserAgent) forHTTPHeaderField:@"User-Agent"];
    [request setValue:@(leanmark::update::kAccept) forHTTPHeaderField:@"Accept"];
    // A fixed language, not the user's preferred languages.
    [request setValue:@"en" forHTTPHeaderField:@"Accept-Language"];
    request.HTTPShouldHandleCookies = NO;
    NSURLSessionDataTask *task = [session dataTaskWithRequest:request];
    [task resume];
    [session finishTasksAndInvalidate];
}

// Only a 200 answer that says it is no larger than the limit is read.
- (void)URLSession:(NSURLSession *)session
              dataTask:(NSURLSessionDataTask *)dataTask
    didReceiveResponse:(NSURLResponse *)response
     completionHandler:(void (^)(NSURLSessionResponseDisposition))completionHandler {
    (void)session;
    (void)dataTask;
    const long long limit = static_cast<long long>(leanmark::update::kMaximumResponseBytes);
    if (![response isKindOfClass:NSHTTPURLResponse.class] ||
        ((NSHTTPURLResponse *)response).statusCode != 200 ||
        response.expectedContentLength > limit) {
        _updateBody = nil;
        completionHandler(NSURLSessionResponseCancel);
        return;
    }
    _updateBody = [NSMutableData data];
    completionHandler(NSURLSessionResponseAllow);
}

// Reading stops, and the answer is dropped, once it passes the limit.
- (void)URLSession:(NSURLSession *)session
          dataTask:(NSURLSessionDataTask *)dataTask
    didReceiveData:(NSData *)data {
    (void)session;
    if (_updateBody == nil) {
        return;
    }
    if (_updateBody.length + data.length > leanmark::update::kMaximumResponseBytes) {
        _updateBody = nil;
        [dataTask cancel];
        return;
    }
    [_updateBody appendData:data];
}

- (void)URLSession:(NSURLSession *)session
                    task:(NSURLSessionTask *)task
    didCompleteWithError:(NSError *)error {
    (void)session;
    (void)task;
    NSData *body = error == nil && _updateBody != nil ? [_updateBody copy] : nil;
    _updateBody = nil;
    const unsigned generation = _requestGeneration;
    __weak LMAppDelegate *weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{
      [weakSelf finishUpdateCheck:body generation:generation];
    });
}

// One request, never a second: a redirect is not followed.
- (void)URLSession:(NSURLSession *)session
                          task:(NSURLSessionTask *)task
    willPerformHTTPRedirection:(NSHTTPURLResponse *)response
                    newRequest:(NSURLRequest *)request
             completionHandler:(void (^)(NSURLRequest *_Nullable))completionHandler {
    (void)session;
    (void)task;
    (void)response;
    (void)request;
    completionHandler(nil);
}

// Offline, rate limited, an error status, JSON that is not a newer release,
// or a check the user turned off meanwhile: nothing is shown.
- (void)finishUpdateCheck:(nullable NSData *)body generation:(unsigned)generation {
    NSString *own = [self buildVersion];
    const auto current = own != nil ? leanmark::update::ParseVersion(UTF8(own)) : std::nullopt;
    std::optional<leanmark::update::Version> found;
    if (body != nil && current) {
        const std::string text(static_cast<const char *>(body.bytes), body.length);
        found = leanmark::update::NewerRelease(text, *current);
    }
    // A check the user turned off while it was in flight keeps nothing, even
    // when it was turned on again before the answer came.
    if (!found || !leanmark::update::KeepsAnswer(_updateEnabled, generation, _updateGeneration)) {
        return;
    }
    _updateFound = @(leanmark::update::VersionString(*found).c_str());
    [self forEachReader:^(LMDocumentWindowController *reader) {
      [reader sendUpdate];
    }];
}

// The release page is built from the version this process found; the page
// only names it.
- (void)openReleaseForVersion:(NSString *)version {
    const auto asked = leanmark::update::ParseVersion(UTF8(version));
    const auto found = _updateFound != nil ? leanmark::update::ParseVersion(UTF8(_updateFound))
                                           : std::nullopt;
    if (!found || !asked || !leanmark::update::SameVersion(*asked, *found)) {
        return;
    }
    NSURL *URL = [NSURL URLWithString:@(leanmark::update::ReleaseUrl(*found).c_str())];
    if (URL != nil) {
        [NSWorkspace.sharedWorkspace openURL:URL];
    }
}

// Dismissing hides that version for good, in every window; a later version
// shows again.
- (void)dismissUpdateVersion:(NSString *)version {
    const auto asked = leanmark::update::ParseVersion(UTF8(version));
    const auto found = _updateFound != nil ? leanmark::update::ParseVersion(UTF8(_updateFound))
                                           : std::nullopt;
    if (!found || !asked || !leanmark::update::SameVersion(*asked, *found)) {
        return;
    }
    _updateDismissed = _updateFound;
    _updateFound = nil;
    [self saveUpdateValue:_updateDismissed forKey:LMUpdateDismissedKey];
    [self forEachReader:^(LMDocumentWindowController *reader) {
      [reader clearUpdate];
    }];
}

- (void)finishSmokeTest:(BOOL)success detail:(NSString *)detail {
    FILE *stream = success ? stdout : stderr;
    const char *detailUTF8 = detail.UTF8String;
    if (detailUTF8 == nullptr) {
        detailUTF8 = "unknown";
    }
    std::fprintf(stream, "LeanMark macOS smoke: %s: %s\n",
                 success ? "PASS" : "FAIL", detailUTF8);
    std::fflush(stream);
    std::exit(success ? EXIT_SUCCESS : EXIT_FAILURE);
}

@end
