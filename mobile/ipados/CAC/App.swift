import UIKit
import WebKit
import UniformTypeIdentifiers

@main
final class AppDelegate: UIResponder, UIApplicationDelegate, WKURLSchemeHandler, WKNavigationDelegate, WKScriptMessageHandler {
    var window: UIWindow?
    let root = UIViewController()
    private var bootstrap: Data?
    let assets = Bundle.main.resourceURL!.appendingPathComponent("Web", isDirectory: true).resolvingSymlinksInPath()

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(self, forURLScheme: "cac")
        config.userContentController.add(self, name: "cacMobile")
        let editor = WKWebView(frame: .zero, configuration: config)
        editor.navigationDelegate = self
        editor.scrollView.contentInsetAdjustmentBehavior = .never
        editor.translatesAutoresizingMaskIntoConstraints = false
        root.view.backgroundColor = .systemBackground
        root.view.addSubview(editor)
        let safe = root.view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            editor.topAnchor.constraint(equalTo: safe.topAnchor),
            editor.bottomAnchor.constraint(equalTo: root.view.keyboardLayoutGuide.topAnchor),
            editor.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            editor.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = root
        window?.makeKeyAndVisible()
        guard let entry = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web"),
              let html = try? Data(contentsOf: entry), !html.isEmpty else {
            startupMessage("CAC could not read Web/index.html from this installation.")
            return true
        }
        // Keep the same origin and navigation restrictions for storage and native messages.
        bootstrap = html
        editor.load(URLRequest(url: URL(string: "cac://localhost/index.html")!, cachePolicy: .reloadIgnoringLocalCacheData))
        return true
    }

    private func startupMessage(_ text: String) {
        let label = UILabel()
        label.numberOfLines = 0
        label.textAlignment = .center
        label.text = text
        label.frame = root.view.bounds.insetBy(dx: 24, dy: 24)
        label.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        root.view.addSubview(label)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        startupMessage("CAC could not open the bundled editor (\((error as NSError).code)).")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        startupMessage("CAC could not load the bundled editor (\((error as NSError).code)).")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        startupMessage("The editor stopped. Close and reopen CAC.")
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) {
            webView.evaluateJavaScript("document.querySelector('#root > *') !== null") { value, error in
                if value as? Bool == true {
                    NSLog("CAC editor mounted")
                } else {
                    NSLog("CAC editor failed to mount")
                    webView.evaluateJavaScript("document.getElementById('boot')?.textContent") { message, _ in
                        self.startupMessage(message as? String ?? "CAC could not read the startup page.")
                    }
                }
            }
        }
    }

    func local(_ url: URL?) -> Bool {
        url?.scheme == "cac" && url?.host == "localhost" && url?.path == "/index.html"
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(local(action.request.url) && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "localhost" else {
            task.didFailWithError(URLError(.badURL)); return
        }
        if local(url), let html = bootstrap {
            task.didReceive(URLResponse(url: url, mimeType: "text/html", expectedContentLength: html.count, textEncodingName: "utf-8"))
            task.didReceive(html)
            task.didFinish()
            return
        }
        // Compare canonical paths on both sides, including the device /var alias.
        let relative = url.path.split(separator: "/")
        guard !relative.isEmpty, !relative.contains(".."), !relative.contains(".") else {
            task.didFailWithError(URLError(.badURL)); return
        }
        let file = relative.reduce(assets) { $0.appendingPathComponent(String($1)) }.resolvingSymlinksInPath()
        guard file.path.hasPrefix(assets.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let mime = ["html":"text/html","js":"text/javascript","mjs":"text/javascript","css":"text/css","woff2":"font/woff2"][file.pathExtension]
            ?? UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: mime.hasPrefix("text/") ? "utf-8" : nil))
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, local(message.webView?.url),
              let json = message.body as? String,
              let request = try? JSONDecoder().decode([String:String].self, from: Data(json.utf8)),
              let data = request["data"] else { return }
        switch request["action"] {
        case "open":
            if let url = URL(string: data), url.scheme == "https", url.host != nil { UIApplication.shared.open(url) }
        case "copy": UIPasteboard.general.string = data
        case "save":
            guard let name = request["name"], name == (name as NSString).lastPathComponent,
                  ["zip","tsx","jsx"].contains((name as NSString).pathExtension),
                  data.utf8.count <= 69905068, let bytes = Data(base64Encoded: data) else { return }
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            let file = folder.appendingPathComponent(name)
            do {
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                try bytes.write(to: file)
                let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
                share.popoverPresentationController?.sourceView = root.view
                share.popoverPresentationController?.sourceRect = CGRect(x: root.view.bounds.midX, y: root.view.bounds.midY, width: 1, height: 1)
                share.completionWithItemsHandler = { _,_,_,_ in try? FileManager.default.removeItem(at: folder) }
                root.present(share, animated: true)
            } catch {
                let alert = UIAlertController(title: "Export failed", message: error.localizedDescription, preferredStyle: .alert)
                alert.addAction(UIAlertAction(title: "OK", style: .default))
                root.present(alert, animated: true)
            }
        default: break
        }
    }
}
