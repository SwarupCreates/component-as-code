import UIKit
import WebKit
import UniformTypeIdentifiers

@main
final class AppDelegate: UIResponder, UIApplicationDelegate, WKURLSchemeHandler, WKNavigationDelegate, WKScriptMessageHandler {
    var window: UIWindow?
    let root = UIViewController()
    let assets = Bundle.main.resourceURL!.appendingPathComponent("Web")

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
        editor.load(URLRequest(url: URL(string: "cac://localhost/index.html")!))
        return true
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
        let file = assets.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(assets.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let mime = ["js":"text/javascript","mjs":"text/javascript","css":"text/css","woff2":"font/woff2"][file.pathExtension]
            ?? UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: nil))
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
