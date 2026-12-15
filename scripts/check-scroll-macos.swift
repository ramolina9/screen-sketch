// Standalone WebKit runner for check-scroll-macos.sh. Does not capture the desktop.
import Cocoa
import WebKit

let app = NSApplication.shared
final class Result: NSObject, WKScriptMessageHandler {
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    print(message.body)
    exit((message.body as? String)?.hasPrefix("PASS") == true ? 0 : 1)
  }
}
let config = WKWebViewConfiguration()
config.userContentController.add(Result(), name: "result")
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1100, height: 800), configuration: config)
let script = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
view.loadHTMLString("<script>" + script + "</script>", baseURL: nil)
DispatchQueue.main.asyncAfter(deadline: .now() + 45) {
  print("WebKit timeout")
  exit(1)
}
app.run()
