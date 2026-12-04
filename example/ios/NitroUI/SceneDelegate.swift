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
