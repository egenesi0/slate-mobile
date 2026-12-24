# Slate for iOS (SwiftUI)

Native iOS version of Slate, written in Swift. The Capacitor app in `../ios` stays as it is until this one reaches parity.

This first slice has the data model, on-device storage and the Day view. Shifts and Settings are placeholders.

## Build (needs a Mac with Xcode 16 or newer)

```bash
brew install xcodegen
cd ios-swift
xcodegen generate
open Slate.xcodeproj
```

Set your development team in Xcode's Signing settings before running on a device.

## Status

Not compiled yet. Written on Linux, where there is no Swift toolchain. Compile it on a Mac before relying on it.
