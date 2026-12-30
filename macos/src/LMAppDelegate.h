#pragma once

#import <AppKit/AppKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface LMAppDelegate : NSObject <NSApplicationDelegate, NSMenuItemValidation>

@property(nonatomic, readonly) BOOL smokeTesting;

- (void)installMainMenu;

// The build's version, from the bundle's CFBundleShortVersionString, which
// CMake fills in from package.json. Settings name it.
- (nullable NSString *)buildVersion;

// Where this launch keeps the reading positions (docs/reading-positions.md),
// or nil in a test launch that names no file.
- (nullable NSString *)placesPath;
// LEANMARK_TEST_SCRIPT: a script to run in each page. A test hook, inert
// unless set; the page's "test|..." messages are then printed.
@property(nonatomic, readonly, nullable) NSString *testScriptPath;

// The optional update check (docs/update-check.md). Off unless the user
// turns it on; at most one request a day, after the first page is shown.
// The check is per process: one check serves every window.
@property(nonatomic, readonly) BOOL updateCheckEnabled;
- (void)setUpdateCheckEnabled:(BOOL)enabled;
// Called by a window once its reader has shown its first page.
- (void)pageShown;
// The newer version this process found and the user has not dismissed.
- (nullable NSString *)pendingUpdateVersion;
- (void)openReleaseForVersion:(NSString *)version;
- (void)dismissUpdateVersion:(NSString *)version;

@end

NS_ASSUME_NONNULL_END
