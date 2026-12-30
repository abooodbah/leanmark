#pragma once

#import <AppKit/AppKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface LMDocument : NSDocument

@property(nonatomic, readonly, nullable) NSURL *documentDirectoryURL;
@property(nonatomic, readonly) BOOL hasSourceFile;

// The key of the document's remembered reading position, the same for every
// spelling of its path (docs/reading-positions.md).
@property(nonatomic, readonly) NSString *placeKey;
// Opened through a link to a heading: the remembered place does not apply.
@property(nonatomic) BOOL opensAtTop;

- (NSDictionary<NSString *, id> *)readerPayloadForTheme:(NSString *)theme;
- (void)reloadFromDisk;
- (void)startWatchingSource;
- (void)stopWatchingSource;

@end

NS_ASSUME_NONNULL_END
