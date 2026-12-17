import Foundation
import WebKit
#if canImport(UIKit)
import UIKit
#endif

@MainActor
final class StudyView: NSObject, WKNavigationDelegate, WKScriptMessageHandlerWithReply, WKScriptMessageHandler {
    let webView: WKWebView
    let store: ProgressStore
    private let document: String
    private let applyAppearance: (String) -> Void

    init(document: String, store: ProgressStore, applyAppearance: @escaping (String) -> Void = { _ in }) {
        self.document = document
        self.store = store
        self.applyAppearance = applyAppearance
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        let controller = webView.configuration.userContentController
        controller.addScriptMessageHandler(self, contentWorld: .page, name: "progress")
        controller.add(self, name: "feedback")
        controller.add(self, name: "appearance")
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        #if canImport(UIKit)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.alwaysBounceHorizontal = false
        webView.allowsLinkPreview = false
        #endif
        start()
    }

    func stop() {
        webView.configuration.userContentController.removeAllScriptMessageHandlers()
        webView.stopLoading()
    }

    private func start() {
        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        if let saved = try? store.read() {
            if let profile = try? JSONSerialization.jsonObject(with: saved) as? [String: Any] {
                applyAppearance(profile["theme"] as? String ?? "system")
            }
            let script = "window.finchInitial='" + saved.base64EncodedString() + "';"
            controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        webView.loadHTMLString(document, baseURL: nil)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { start() }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let allowed = action.targetFrame?.isMainFrame == true &&
                      action.navigationType == .other && action.request.url?.absoluteString == "about:blank"
        decisionHandler(allowed ? .allow : .cancel)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.name == "progress",
              let text = message.body as? String else {
            replyHandler(false, nil)
            return
        }
        do {
            try store.save(text)
            replyHandler(true, nil)
        } catch { replyHandler(false, nil) }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let kind = message.body as? String else { return }
        if message.name == "appearance" {
            if ["light", "dark", "system"].contains(kind) { applyAppearance(kind) }
            return
        }
        guard message.name == "feedback" else { return }
        #if canImport(UIKit)
        UINotificationFeedbackGenerator().notificationOccurred(kind == "right" ? .success : .warning)
        #endif
    }
}
