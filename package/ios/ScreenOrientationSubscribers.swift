public import UIKit

// UIKit asks the app delegate (before iOS 27) and the scene delegate (iOS 27
// and later) which orientations are allowed. The simplest wiring is to return
// `ScreenOrientationDelegate.supportedInterfaceOrientations` from both; see the
// README's "Native setup".
//
// These two classes are for apps that dispatch to per-module delegate
// subscribers, declared in package.json under `nitroUI.ios`. They answer with
// the lock, and with `nil` when unlocked so the app's own default applies.
// They conform to no protocol here: the app that hosts the subscribers adds
// its own protocol conformance, e.g.
// `extension ScreenOrientationAppDelegateSubscriber: NitroAppDelegateSubscriber {}`.

@MainActor
public final class ScreenOrientationAppDelegateSubscriber {
  public init() {}

  public func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask? {
    ScreenOrientationDelegate.lockMask
  }
}

@MainActor
public final class ScreenOrientationSceneDelegateSubscriber {
  public init() {}

  public func supportedInterfaceOrientations(for windowScene: UIWindowScene) -> UIInterfaceOrientationMask? {
    ScreenOrientationDelegate.lockMask
  }
}
