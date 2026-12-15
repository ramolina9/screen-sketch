import Cocoa
import WebKit

let app = NSApplication.shared
let url = URL(fileURLWithPath: CommandLine.arguments[1])
let lib = try String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8)
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1100, height: 880))
class Test: NSObject, WKNavigationDelegate {
  func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
    Task { @MainActor in
      do {
        var frames = [String]()
        for n in 0...11 {
          if n == 11 {
            view.setFrameSize(NSSize(width: 1100, height: 2800))
            _ = try await view.evaluateJavaScript("panel.style.height='2400px';panel.scrollTop=0")
          }
          let bounds =
            try await view.evaluateJavaScript(
              "panel.scrollTop=\(n*192); [panel.getBoundingClientRect().x,panel.getBoundingClientRect().y,panel.clientWidth,panel.clientHeight,panel.scrollTop]"
            ) as! [Double]
          let config = WKSnapshotConfiguration()
          config.rect = CGRect(x: bounds[0], y: bounds[1], width: bounds[2], height: bounds[3])
          let image = try await view.takeSnapshot(configuration: config)
          let bmp = NSBitmapImageRep(data: image.tiffRepresentation!)!

          frames.append(bmp.representation(using: .png, properties: [:])!.base64EncodedString())
        }
        // The last snapshot is an independent reference with all 50 rows visible.
        let js =
          lib + "\n" + """
            const ref = await Engine.decode('data:image/png;base64,' + frames.pop());
            const out = await Engine.decode(await Engine.stitch(frames));
            if (ref.width !== out.width || ref.height !== out.height) throw Error('size');
            const ctx = Engine.surface(out.width, out.height);
            function pixels(img) {
              ctx.drawImage(img, 0, 0);
              return ctx.getImageData(0, 0, out.width, out.height).data;
            }
            const expected = pixels(ref);
            const actual = pixels(out);
            const mismatch = actual.findIndex((v,i) => v !== expected[i]);
            if (mismatch >= 0) throw Error('mismatch '+mismatch);
            return 'PASS '+frames.length+' snapshots, 50 rows, '+out.width+'x'+out.height;
            """
        view.callAsyncJavaScript(js, arguments: ["frames": frames], in: nil, in: .page) { result in
          print("RESULT", result)
          switch result {
          case .success: exit(0)
          case .failure: exit(1)
          }
        }
      } catch {
        print(error)
        exit(1)
      }
    }
  }
}
let test = Test()
view.navigationDelegate = test
view.loadFileURL(url, allowingReadAccessTo: url)
DispatchQueue.main.asyncAfter(deadline: .now() + 35) { exit(2) }
app.run()
