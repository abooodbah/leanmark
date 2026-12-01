#pragma once

#import <AppKit/AppKit.h>

@class LMDocument;

NS_ASSUME_NONNULL_BEGIN

@interface LMDocumentWindowController : NSWindowController

- (instancetype)initWithDocument:(LMDocument *)document NS_DESIGNATED_INITIALIZER;
- (instancetype)initWithWindow:(nullable NSWindow *)window NS_UNAVAILABLE;
- (instancetype)initWithCoder:(NSCoder *)coder NS_UNAVAILABLE;

- (void)documentContentDidChange;
// The update check (docs/update-check.md): the choice, and a newer release
// the check found, or nothing to take a shown one away.
- (void)sendUpdateCheckState;
- (void)sendUpdate;
- (void)clearUpdate;
- (void)showStatus:(NSString *)message tone:(NSString *)tone;

- (void)focusFind;
- (void)findNext:(BOOL)backwards;
- (void)reloadDocument;
- (void)printDocument;
- (void)zoomBy:(NSInteger)direction;
- (void)resetZoom;
// Menu zoom: an expanded figure in the reader takes it, otherwise the page.
- (void)zoomCommand:(NSString *)action;
- (void)cycleTheme;
// Menu commands the reader page carries out: next text width, settings panel.
- (void)widthCommand;
- (void)settingsCommand;

- (void)runSmokeCheckWithCompletion:
    (void (^)(BOOL success, NSString *detail))completion;

@end

NS_ASSUME_NONNULL_END
