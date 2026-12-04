# nitro-ui-screen-orientation

Screen orientation for NitroUI apps on iOS and Android: read, lock and watch the interface orientation.

Modelled on [`expo-screen-orientation`](https://docs.expo.dev/versions/latest/sdk/screen-orientation/), with a plain Promise and callback API and a React hook.

## Platforms

| Platform | Minimum | Built on |
| --- | --- | --- |
| iOS | 16.0 | `UIWindowScene.effectiveGeometry`, `requestGeometryUpdate` and the app's delegates' supported orientations |
| Android | 8.0 (API 26) | `Activity.requestedOrientation` and the display's rotation |

Requires NitroUI 0.3 (`nitro-ui-renderer` >= 0.3.0), `nitro-core` 1.0 alpha and React 19.

## Install

```sh
bun add nitro-ui-screen-orientation
# or
npm install nitro-ui-screen-orientation
```

Then link the native module, do the iOS setup below, and rebuild the app:

```sh
bun run nitro-ui prepare
bun run nitro-ui ios      # or: bun run nitro-ui android
```

`nitro-ui prepare` links every dependency whose `nitro.json` is a bare Nitro module, so nothing else needs registering.

## Native setup

### iOS: return the lock from your delegates

NitroUI owns the view controllers, so a lock can't live in a `supportedInterfaceOrientations` override. UIKit asks the app delegate (before iOS 27) and the scene delegate (iOS 27 and later) instead. Return `ScreenOrientationDelegate.supportedInterfaceOrientations` from both. It is the lock when one is set, and your Info.plist's orientations otherwise.

`ios/NitroUI/AppDelegate.swift`:

```swift
import NitroScreenOrientation
import NitroUIApp
import NitroUIDev
import NitroUIRuntime
import UIKit

@main
final class AppDelegate: NitroUIAppDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    nitroUIRegisterAppModules()
    registerDevLoader()
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  // nitro-ui-screen-orientation: UIKit asks here before iOS 27.
  func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
    ScreenOrientationDelegate.supportedInterfaceOrientations
  }
}
```

`ios/NitroUI/SceneDelegate.swift`:

```swift
import NitroScreenOrientation
import NitroUIRuntime
import UIKit

final class SceneDelegate: NitroUISceneDelegate {
  // nitro-ui-screen-orientation: UIKit asks the scene from iOS 27.
  @available(iOS 27.0, *)
  @objc(supportedInterfaceOrientationsForWindowScene:)
  func supportedInterfaceOrientations(for windowScene: UIWindowScene) -> UIInterfaceOrientationMask {
    ScreenOrientationDelegate.supportedInterfaceOrientations
  }
}
```

If your app delegate already answers `supportedInterfaceOrientationsFor`, return `ScreenOrientationDelegate.supportedInterfaceOrientations` from it, or narrow your own mask with it. Without this wiring, `lockAsync` rejects with `NOT_CONFIGURED`.

If your app dispatches to per-module delegate subscribers, the package also ships `ScreenOrientationAppDelegateSubscriber` and `ScreenOrientationSceneDelegateSubscriber`, listed under `nitroUI.ios` in its `package.json`. They return `ScreenOrientationDelegate.lockMask` (the lock, or `nil` when unlocked) and conform to no protocol, so add your host's conformance in the app, for example `extension ScreenOrientationAppDelegateSubscriber: MyAppDelegateSubscriber {}`.

### iOS: Info.plist orientations

A lock can only narrow the orientations the app allows. The NitroUI starter already allows these through the Xcode build settings (`INFOPLIST_KEY_UISupportedInterfaceOrientations_iPhone` / `_iPad`); if your app has changed them, the equivalent Info.plist entries are:

```xml
<key>UISupportedInterfaceOrientations~iphone</key>
<array>
  <string>UIInterfaceOrientationPortrait</string>
  <string>UIInterfaceOrientationLandscapeLeft</string>
  <string>UIInterfaceOrientationLandscapeRight</string>
</array>
<key>UISupportedInterfaceOrientations~ipad</key>
<array>
  <string>UIInterfaceOrientationPortrait</string>
  <string>UIInterfaceOrientationPortraitUpsideDown</string>
  <string>UIInterfaceOrientationLandscapeLeft</string>
  <string>UIInterfaceOrientationLandscapeRight</string>
</array>
```

Add `UIInterfaceOrientationPortraitUpsideDown` to the iPhone list to allow `portraitDown` there. On iPad, iPadOS ignores orientation locks for apps that can multitask; to lock on iPad, opt out of multitasking:

```xml
<key>UIRequiresFullScreen</key>
<true/>
```

### Android

None. No permission or manifest entry is needed. Leave `android:screenOrientation` off the `MainActivity` (or set it to `unspecified`), so `default` means the system's choice. The module works whether or not the Activity declares `android:configChanges="orientation|screenSize"`: without it a rotation recreates the Activity, and NitroUI keeps the JavaScript runtime across that.

## Usage

```tsx
import { useEffect } from 'react'
import { lockAsync, unlockAsync, useScreenOrientation, ScreenOrientationError } from 'nitro-ui-screen-orientation'
import { Text } from 'nitro-ui-renderer'

function VideoScreen() {
  const state = useScreenOrientation()

  useEffect(() => {
    lockAsync('landscape').catch((error) => {
      if (error instanceof ScreenOrientationError && error.code === 'UNSUPPORTED_LOCK') return
      console.warn(error)
    })
    return () => {
      unlockAsync().catch(() => {})
    }
  }, [])

  return <Text>{state === null ? '…' : `${state.orientation} (lock: ${state.lock})`}</Text>
}
```

Without React:

```ts
import { addOrientationChangeListener, getStateAsync } from 'nitro-ui-screen-orientation'

const unsubscribe = addOrientationChangeListener(({ orientation, lock }) => {
  console.log('now', orientation, 'lock', lock)
})
const { orientation } = await getStateAsync()
// later
unsubscribe()
```

## API

### `getStateAsync(): Promise<OrientationState>`

The current orientation and lock.

### `getOrientationAsync(): Promise<Orientation>`

Which way the interface is turned now. `unknown` before the window is on screen.

### `getOrientationLockAsync(): Promise<OrientationLock>`

The lock in force: `default` when unlocked. On Android, `other` when something outside this package set `Activity.requestedOrientation` to a value with no `OrientationLock` equivalent.

### `lockAsync(lock: OrientationLock): Promise<void>`

Allows only the orientations of `lock`, and turns the screen to one of them when the current one isn't. Resolves once the lock is set; the rotation follows, and change listeners report it. `lockAsync('default')` unlocks.

On iOS the lock is narrowed to the orientations your Info.plist allows, so `all` on an iPhone means the Info.plist's set (no upside-down by default).

Rejects with a `ScreenOrientationError`:

| `code` | When |
| --- | --- |
| `INVALID_LOCK` | `other` or `unknown`, which read back but aren't locks |
| `UNSUPPORTED_LOCK` | `supportsOrientationLockAsync(lock)` is false here |
| `NOT_CONFIGURED` | iOS: the app's delegates don't return `ScreenOrientationDelegate.supportedInterfaceOrientations` |
| `NO_ACTIVITY` | Android: there's no Activity yet |
| `UNKNOWN` | any other native failure |

### `unlockAsync(): Promise<void>`

Lifts the lock, so the interface follows the device within the app's own orientations. Same as `lockAsync('default')`.

### `supportsOrientationLockAsync(lock: OrientationLock): Promise<boolean>`

Whether `lock` can take effect on this device. `other` and `unknown` never can.

- iOS: the lock shares an orientation with the Info.plist and, on an iPad that can multitask (no `UIRequiresFullScreen`), allows every orientation the Info.plist does.
- Android: on Android 16 (API 36) and later, for apps targeting API 36, the system ignores orientation requests on screens 600dp and wider, so only `default` and `all` are supported there.

### `addOrientationChangeListener(listener: (state: OrientationState) => void): Unsubscribe`

Calls `listener` with the new state whenever the orientation or the lock changes, by any caller. It isn't called with the current state; read that with `getStateAsync()` after adding the listener. Returns a function that removes the listener; calling it again does nothing.

### `removeOrientationChangeListeners(): void`

Removes every listener added with `addOrientationChangeListener`, including the one `useScreenOrientation` holds.

### `useScreenOrientation(): OrientationState | null`

React hook: the current orientation and lock, kept up to date while the component is mounted. `null` until the first read resolves.

### `ORIENTATION_LOCKS`

The locks that can be applied, as a readonly array: every `OrientationLock` except `other` and `unknown`.

### Types

```ts
type Orientation = 'unknown' | 'portraitUp' | 'portraitDown' | 'landscapeLeft' | 'landscapeRight'

type OrientationLock =
  | 'default' | 'all'
  | 'portrait' | 'portraitUp' | 'portraitDown'
  | 'landscape' | 'landscapeLeft' | 'landscapeRight'
  | 'other' | 'unknown'

interface OrientationState {
  orientation: Orientation
  lock: OrientationLock
}

type Unsubscribe = () => void

type ScreenOrientationErrorCode = 'INVALID_LOCK' | 'UNSUPPORTED_LOCK' | 'NOT_CONFIGURED' | 'NO_ACTIVITY' | 'UNKNOWN'

class ScreenOrientationError extends Error {
  readonly code: ScreenOrientationErrorCode
  readonly lock: OrientationLock | undefined
}
```

`landscapeLeft` has the top of the interface on the right (the device turned clockwise from portrait), `landscapeRight` on the left, as in Expo and UIKit. `default` is the app's own setting: the Info.plist's orientations on iOS, `SCREEN_ORIENTATION_UNSPECIFIED` on Android. `all` is every orientation the app allows on iOS, and `SCREEN_ORIENTATION_FULL_SENSOR` (upside-down included) on Android.

## Platform differences and limitations

- The lock is per process and shared by every caller. It outlives the screen that set it: unlock when you leave.
- A JavaScript reload starts unlocked on both platforms.
- iOS: iPadOS ignores locks for iPad apps that can multitask; `supportsOrientationLockAsync` returns false for any lock narrower than the Info.plist's set there, and `lockAsync` rejects with `UNSUPPORTED_LOCK`. Set `UIRequiresFullScreen` to lock on iPad.
- iOS: a resizable scene (iPhone Mirroring, Stage Manager) treats the lock as a preference; the system may not rotate.
- iOS: `portraitDown` is unsupported on iPhone unless the Info.plist allows upside-down.
- iOS: the orientation is the interface's (`effectiveGeometry.interfaceOrientation`), not the device's. Lying flat or turning to an orientation the lock forbids reports no change.
- Android: on Android 16+ with `targetSdk` 36+, the system ignores orientation requests on screens 600dp and wider; only `default` and `all` are supported there.
- Android: locking to an orientation other than the current one recreates the Activity (unless it declares `configChanges`); NitroUI keeps the JavaScript runtime and state.
- Android: `getOrientationLockAsync` reads `Activity.requestedOrientation` when this package hasn't set a lock, so a value set elsewhere reads back as its equivalent lock or `other`. iOS reads back only this package's lock.
- Not yet verified on physical devices.

## Expo equivalent

This package mirrors [`expo-screen-orientation`](https://docs.expo.dev/versions/latest/sdk/screen-orientation/): `getOrientationAsync`, `getOrientationLockAsync`, `lockAsync`, `unlockAsync`, `supportsOrientationLockAsync`, `addOrientationChangeListener` and `removeOrientationChangeListeners` have the same names and roles. Differences: orientations and locks are string unions (`'landscapeLeft'`) instead of numeric enums, the listener receives `{ orientation, lock }` and returns an unsubscribe function instead of a subscription object, failures are `ScreenOrientationError` with a `code`, and there's no `lockPlatformAsync` or `getPlatformOrientationLockAsync`. On iOS, setup is a delegate method rather than a config plugin.

## License

MIT © 2026 Jon Stuebe
