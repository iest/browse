import AppKit
import WebKit

// Exercise the packaged content scripts in WebKit without loading a personal browser profile.
let app = NSApplication.shared
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
let world = WKContentWorld.world(name: "BrowseTest")
let scripts = config.userContentController
func inject(_ source: String) {
    scripts.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart,
                                      forMainFrameOnly: true, in: world))
}
inject("""
globalThis.browser = { runtime: { id: "test", onMessage: {
    addListener(fn) { globalThis.dispatch = fn }
} } }
""")
for file in ["helpers", "content"] {
    inject(try String(contentsOfFile: "dist-safari/extension/\(file)-bundle.js", encoding: .utf8))
}
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 800, height: 600), configuration: config)
final class Delegate: NSObject, WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.callAsyncJavaScript("""
        async function rpc(action, payload = {}) {
            const reply = await dispatch({ __bfx: true, action, payload }, { id: "test" })
            if (!reply.ok) throw Error(JSON.stringify(reply.error))
            return reply.result
        }
        const receiverToken = (await rpc("installHelpers")).token
        await rpc("installInjected", { receiverToken })
        const snapshot = await rpc("callHelper", { method: "capture", receiverToken, specJson: '[{"v":{}}]' })
        if (!JSON.stringify(snapshot).includes("Submit")) throw Error("Missing button: " + JSON.stringify(snapshot))
        document.querySelector("input").focus()
        await rpc("insertText", { text: "WebKit" })
        const button = document.querySelector("button")
        const r = button.getBoundingClientRect()
        for (const kind of ["move", "down", "up"]) {
            await rpc("pointer", { kind, x: r.x + 5, y: r.y + 5, button: "left", clickCount: 1, modifiers: 0 })
        }
        if (button.textContent !== "WebKit") throw Error("Input or click failed")
        return true
        """, arguments: [:], in: nil, in: world) { result in
            switch result {
            case .success: print("WebKit snapshot, text entry and click passed"); exit(0)
            case .failure(let error): print((error as NSError).userInfo); exit(1)
            }
        }
    }
}
let delegate = Delegate()
view.navigationDelegate = delegate
view.loadHTMLString("""
<input><button onclick="this.textContent=document.querySelector('input').value">Submit</button>
""", baseURL: URL(string: "https://example.test/"))
DispatchQueue.main.asyncAfter(deadline: .now() + 20) { print("WebKit timed out"); exit(1) }
app.run()
