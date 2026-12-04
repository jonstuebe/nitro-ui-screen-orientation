# Changelog

## 0.1.0 — initial release

- Read the orientation and lock: `getStateAsync()`, `getOrientationAsync()`, `getOrientationLockAsync()`.
- Lock and unlock: `lockAsync(lock)` turns the screen to an allowed orientation when the current one isn't; `unlockAsync()` lifts the lock.
- `supportsOrientationLockAsync(lock)`: whether a lock can take effect on this device.
- `addOrientationChangeListener(listener)` (returns an unsubscribe function) and `removeOrientationChangeListeners()`.
- `useScreenOrientation()`: the live orientation and lock in a React component.
- Typed failures: every rejection is a `ScreenOrientationError` with a `code` (`INVALID_LOCK`, `UNSUPPORTED_LOCK`, `NOT_CONFIGURED`, `NO_ACTIVITY`, `UNKNOWN`).
- iOS 16+ (window scene geometry and the app's delegates) and Android 8.0 / API 26+ (`Activity.requestedOrientation`).
