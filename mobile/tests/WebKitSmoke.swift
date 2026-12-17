// Uses the actual Swift bridge and file store in a temporary sandbox on macOS.
import AppKit
import WebKit

@main
struct WebKitSmoke {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        Task { @MainActor in
            do { try await verify(); print("WebKit local progress, review and reset passed"); exit(0) }
            catch { print("Failure", error); exit(1) }
        }
        app.run()
    }

    @MainActor static func verify() async throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let store = try ProgressStore(root: dir)
        defer { try? FileManager.default.removeItem(at: dir) }
        let page = try String(contentsOfFile: "build/www/finch.html", encoding: .utf8)
        let excluded = try store.directory.resourceValues(forKeys: [.isExcludedFromBackupKey])
        precondition(excluded.isExcludedFromBackup == true)
        func ready(_ view: WKWebView) async throws {
            for _ in 0..<120 {
                if (try? await view.evaluateJavaScript("document.getElementById('question') !== null")) as? Bool == true { return }
                try await Task.sleep(nanoseconds: 100_000_000)
            }
            throw NSError(domain: "Offline document did not load", code: 1)
        }
        func check(_ view: WKWebView, _ command: String) async throws {
            let ok = try await view.evaluateJavaScript(command)
            if ok as? Bool != true { throw NSError(domain: "Failed check " + command, code: 1) }
        }
        let first = StudyView(document: page, store: store)
        try await ready(first.webView)
        try await check(first.webView, """
            run('level','frm2'); run('bookmark');
            choose(here(session()).order.indexOf(0));advance();run('explain');
            run('guess',here(session()).id);run('close');
            xp()===10 && bank.length===7236 && current().guessed.length===1 && !document.links.length
        """)
        try await Task.sleep(nanoseconds: 300_000_000)
        let data = try store.read()
        precondition(!data.isEmpty)
        first.stop()
        let next = StudyView(document: page, store: store)
        try await ready(next.webView)
        try await check(next.webView, """
            state.level==='frm2' && xp()===10 && current().saved[0]===here(session()).id &&
            current().guessed[0]===here(session()).id && here(session()).graded
        """)
        try await check(next.webView, "run('stats');run('reset');run('confirmReset'); xp()===0")
        try await Task.sleep(nanoseconds: 300_000_000)
        next.stop()
        let reset = StudyView(document: page, store: store)
        try await ready(reset.webView)
        try await check(reset.webView, "xp()===0 && !state.levels.frm2.guessed.length && !state.levels.frm2.saved.length")
        reset.stop()
    }
}
