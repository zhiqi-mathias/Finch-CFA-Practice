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

    init(document: String, store: ProgressStore) {
        self.document = document
        self.store = store
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        let controller = webView.configuration.userContentController
        controller.addScriptMessageHandler(self, contentWorld: .page, name: "progress")
        controller.add(self, name: "feedback")
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        #if canImport(UIKit)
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
        guard message.frameInfo.isMainFrame, message.name == "feedback",
              let kind = message.body as? String else { return }
        #if canImport(UIKit)
        UINotificationFeedbackGenerator().notificationOccurred(kind == "right" ? .success : .warning)
        #endif
    }
}
