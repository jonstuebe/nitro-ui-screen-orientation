# nitro-ui-screen-orientation

`package/` is the published npm package; `example/` is a NitroUI app that uses it.

## Layout

- `package/src/ScreenOrientation.nitro.ts` (and `src/types/`): the Nitro spec. `package/src/index.ts`: the public API (plain Promises, listeners and a React hook).
- `package/ios/`: Swift. `HybridScreenOrientation.swift` is the hybrid object; `ScreenOrientationDelegate.swift` holds the lock that the app's delegates return to UIKit; `ScreenOrientationSubscribers.swift` has optional per-module delegate subscriber classes (listed under `nitroUI.ios` in `package/package.json`), which conform to no protocol.
- `package/android/src/main/java/com/margelo/nitro/nitroui/screenorientation/HybridScreenOrientation.kt`: Kotlin.
- `package/nitrogen/generated/`: generated bindings. Committed and shipped; never edit by hand.
- `package/nitro.json`: cxxNamespace `nitroui::screenorientation`, Swift module `NitroScreenOrientation`, Kotlin package `com.margelo.nitro.nitroui.screenorientation`.
- No extra Android dependencies: the Kotlin uses `nitro-ui-renderer`'s `AndroidHost` and AndroidX Fragment, which NitroUI already ships.

## Regenerate nitrogen

After changing the spec or `nitro.json`:

```sh
cd package
bun install
bun run specs        # nitrogen . --out nitrogen/generated
bun run typecheck
```

Commit the regenerated `nitrogen/generated/`.

## Example app

The example depends on `"nitro-ui-screen-orientation": "file:../package"`. Bun copies a `file:` dependency, so reinstall after changing the package:

```sh
cd example
rm -rf node_modules/nitro-ui-screen-orientation && bun install   # runs nitro-ui prepare
bun run typecheck
bun run nitro-ui ios --build-only
bun run nitro-ui android --build-only
```

The example wires iOS the way the README tells users to: `example/ios/NitroUI/AppDelegate.swift` and `SceneDelegate.swift` return `ScreenOrientationDelegate.supportedInterfaceOrientations`.

Native builds are large (about 13 GB). Remove `example/.nitro/build`, `example/.nitro/android`, `example/android/app/build`, `example/android/.gradle`, `example/ios/build` and the `ScreenOrientationExample-*` DerivedData folder when done.

## Checks before a release

- `bun run typecheck` in `package/` and `example/`.
- Both native builds pass.
- `npm pack --dry-run` in `package/` lists the spec, `src/index.ts`, `src/types/`, `ios/`, `android/`, `nitrogen/generated/`, `nitro.json`, `Package.swift`, `README.md` and `LICENSE`, and nothing else.
- `package/README.md` is a copy of the root `README.md`.
