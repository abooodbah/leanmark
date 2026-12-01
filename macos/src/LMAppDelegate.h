#pragma once

#import <AppKit/AppKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface LMAppDelegate : NSObject <NSApplicationDelegate, NSMenuItemValidation>

@property(nonatomic, readonly) BOOL smokeTesting;

- (void)installMainMenu;

// The build's version, from the bundle's CFBundleShortVersionString, which
// CMake fills in from package.json. Settings name it.
- (nullable NSString *)buildVersion;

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
