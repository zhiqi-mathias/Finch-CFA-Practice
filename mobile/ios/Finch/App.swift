import UIKit
import WebKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: nil, sessionRole: session.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var study: StudyView?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: windowScene)
        let root = UIViewController()
        root.view.backgroundColor = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 23/255, green: 35/255, blue: 55/255, alpha: 1) : .white
        }
        window.rootViewController = root
        self.window = window
        do {
            let folder = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                     appropriateFor: nil, create: true)
            guard let url = Bundle.main.url(forResource: "finch", withExtension: "html") else {
                throw CocoaError(.fileNoSuchFile)
            }
            let app = StudyView(document: try String(contentsOf: url, encoding: .utf8),
                                store: try ProgressStore(root: folder)) { [weak window] mode in
                switch mode {
                case "dark": window?.overrideUserInterfaceStyle = .dark
                case "light": window?.overrideUserInterfaceStyle = .light
                default: window?.overrideUserInterfaceStyle = .unspecified
                }
            }
            study = app
            let view = app.webView
            view.translatesAutoresizingMaskIntoConstraints = false
            root.view.addSubview(view)
            let safe = root.view.safeAreaLayoutGuide
            NSLayoutConstraint.activate([
                view.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
                view.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
                view.topAnchor.constraint(equalTo: safe.topAnchor),
                view.bottomAnchor.constraint(equalTo: safe.bottomAnchor)
            ])
        } catch {
            let label = UILabel()
            label.numberOfLines = 0
            label.textAlignment = .center
            label.text = "Finch couldn’t start. Check available storage and reopen the app."
            label.frame = root.view.bounds.insetBy(dx: 28, dy: 50)
            root.view.addSubview(label)
        }
        window.makeKeyAndVisible()
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        study?.stop()
        study = nil
    }
}
