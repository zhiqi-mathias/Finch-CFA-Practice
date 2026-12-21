// Uses the actual Swift bridge and file store in a temporary sandbox on macOS.
import AppKit
import WebKit

@main
struct WebKitSmoke {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        Task { @MainActor in
            do { try await verify(); print("WebKit passed offline startup, night mode, review, relaunch, failed reset, recovery, reset, cases and local written drafts"); exit(0) }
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
        func waitFor(_ view: WKWebView, _ condition: String) async throws {
            for _ in 0..<120 {
                if (try? await view.evaluateJavaScript(condition)) as? Bool == true { return }
                try await Task.sleep(nanoseconds: 100_000_000)
            }
            throw NSError(domain: "Timed out waiting for " + condition, code: 1)
        }
        func ready(_ view: WKWebView) async throws {
            try await waitFor(view, "document.getElementById('question') !== null")
        }
        func check(_ view: WKWebView, _ command: String) async throws {
            let ok = try await view.evaluateJavaScript(command)
            if ok as? Bool != true { throw NSError(domain: "Failed check " + command, code: 1) }
        }
        var appearance = ""
        let first = StudyView(document: page, store: store) { appearance = $0 }
        precondition(!first.webView.configuration.websiteDataStore.isPersistent)
        first.webView.frame = CGRect(x: 0, y: 0, width: 375, height: 667)
        try await ready(first.webView)
        try await check(first.webView, """
            run('settings');
            document.querySelector('dialog [data-act=theme][data-value=dark]').click();
            document.querySelector('dialog [data-act=close]').click();
            document.documentElement.dataset.theme==='dark' &&
            document.querySelector('#theme-toggle').getAttribute('aria-pressed')==='true'
        """)
        try await check(first.webView, """
            run('level','frm2'); run('bookmark');
            choose(here(session()).order.indexOf(0));advance();run('explain');
            run('guess',here(session()).id);run('close');
            xp()===10 && bank.length===7236 && current().guessed.length===1 && !document.links.length
        """)
        try await Task.sleep(nanoseconds: 300_000_000)
        let data = try store.read()
        precondition(!data.isEmpty)
        precondition(appearance == "dark")
        first.stop()
        appearance = ""
        let next = StudyView(document: page, store: store) { appearance = $0 }
        precondition(appearance == "dark")
        try await ready(next.webView)
        try await check(next.webView, """
            document.documentElement.dataset.theme==='dark' &&
            state.level==='frm2' && xp()===10 && current().saved[0]===here(session()).id &&
            current().guessed[0]===here(session()).id && here(session()).graded
        """)
        // Select an answer through the same controls a learner uses, then
        // destroy the view before checking it. Only the private file survives.
        try await check(next.webView, """
            document.querySelector('nav [data-value=tests]').click();
            document.querySelector('[data-act=size][data-value="10"]').click();
            document.querySelector('[data-act=start]').click();
            document.querySelectorAll('[data-act=pick]')[1].click();
            document.querySelector('.answer.selected .key').textContent==='B'
        """)
        let prompt = try await next.webView.evaluateJavaScript("document.querySelector('#question').textContent") as? String
        try await Task.sleep(nanoseconds: 300_000_000)
        next.stop()
        let resumed = StudyView(document: page, store: store)
        try await ready(resumed.webView)
        let question = try await resumed.webView.evaluateJavaScript("document.querySelector('#question').textContent") as? String
        precondition(prompt != nil && question == prompt)
        try await check(resumed.webView, """
            document.querySelector('nav .active').textContent.includes('Tests') &&
            document.querySelector('.answer.selected .key').textContent==='B' &&
            document.querySelector('[data-act=advance]').textContent==='Check answer'
        """)
        // Cause a real filesystem write error in this disposable store.
        let manager = FileManager.default
        let backup = dir.appendingPathComponent("original")
        try manager.moveItem(at: store.file, to: backup)
        try manager.createDirectory(at: store.file, withIntermediateDirectories: false)
        try Data("busy".utf8).write(to: store.file.appendingPathComponent("sentinel"))
        let resetButtons = """
            document.querySelector('#status [data-act=stats]').click();
            document.querySelector('dialog [data-act=reset]').click();
            document.querySelector('dialog [data-act=confirmReset]').click();
            true
        """
        try await check(resumed.webView, resetButtons)
        try await waitFor(resumed.webView, "document.querySelector('#dialog-title').textContent.includes('Couldn’t reset')")
        try await check(resumed.webView, "xp()===10 && current().saved.length===1 && current().guessed.length===1")
        resumed.stop()
        try manager.removeItem(at: store.file)
        // Opening damaged progress should never silently overwrite it.
        let damaged = Data("{broken".utf8)
        try damaged.write(to: store.file)
        let recovery = StudyView(document: page, store: store)
        try await ready(recovery.webView)
        try await check(recovery.webView, """
            document.querySelector('[data-act=bookmark]').click();
            !document.getElementById('storage-warning').hidden
        """)
        try await Task.sleep(nanoseconds: 200_000_000)
        let intact = try Data(contentsOf: store.file)
        precondition(intact == damaged)
        recovery.stop()
        try manager.removeItem(at: store.file)
        try manager.moveItem(at: backup, to: store.file)
        let restored = StudyView(document: page, store: store)
        try await ready(restored.webView)
        try await check(restored.webView, "xp()===10 && current().saved.length===1 && current().guessed.length===1")
        try await check(restored.webView, resetButtons)
        try await waitFor(restored.webView, "xp()===0 && !document.querySelector('dialog[open]')")
        restored.stop()
        let reset = StudyView(document: page, store: store)
        try await ready(reset.webView)
        try await check(reset.webView, "state.theme==='system' && xp()===0 && !state.levels.frm2.guessed.length && !state.levels.frm2.saved.length")
        try await check(reset.webView, """
            run('level',2);run('examMode','exam');run('examStart','sets');
            session().cards.length===4 && document.querySelectorAll('.exam-case table').length>0
        """)
        try await check(reset.webView, """
            run('level',3);run('pathway','private');run('examMode','exam');run('examStart','written');
            const area=document.querySelector('textarea');
            area.value='memo <local> & private';area.dispatchEvent(new Event('input',{bubbles:true}));
            document.querySelectorAll('textarea').length===3 && !document.querySelector('.exam-check')
        """)
        try await Task.sleep(nanoseconds: 350_000_000)
        reset.stop()
        let essay = StudyView(document: page, store: store)
        try await waitFor(essay.webView, "document.querySelector('textarea')?.value==='memo <local> & private'")
        try await check(essay.webView, """
            document.querySelector('[data-act=essayChoice]').click();
            document.querySelectorAll('textarea').forEach(t=>{t.value='my response';t.dispatchEvent(new Event('input',{bubbles:true}))});
            document.querySelector('[data-act=essaySubmit]').click();
            document.querySelectorAll('.exam-check').length>5 && document.querySelector('textarea').readOnly
        """)
        essay.stop()
    }
}
