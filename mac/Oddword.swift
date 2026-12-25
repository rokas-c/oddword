import Cocoa
import WebKit

@main
@MainActor
final class Oddword: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var service: Process?
    private var parentPipe: Pipe?
    private var address = ""
    private var port = 3220
    private var quitting = false
    private let status = NSTextField(labelWithString: "Kuriamas kambarys…")

    static func main() {
        let app = NSApplication.shared
        let delegate = Oddword()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    private func menus() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            let submenu = NSMenu(title: title)
            item.submenu = submenu
            bar.addItem(item)
            return submenu
        }
        let main = menu("Oddword")
        main.addItem(withTitle: "Apie Oddword", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        main.addItem(.separator())
        main.addItem(withTitle: "Slėpti Oddword", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        main.addItem(withTitle: "Baigti Oddword", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let room = menu("Kambarys")
        room.addItem(withTitle: "Kopijuoti prisijungimo nuorodą", action: #selector(copyURL), keyEquivalent: "k").target = self
        room.addItem(withTitle: "Atnaujinti rodinį", action: #selector(refresh), keyEquivalent: "r").target = self
        room.addItem(withTitle: "Visas ekranas", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.control,.command]
        let edit = menu("Taisymas")
        for (title,action,key) in [("Iškirpti","cut:","x"),("Kopijuoti","copy:","c"),("Įklijuoti","paste:","v"),("Žymėti viską","selectAll:","a")] {
            edit.addItem(withTitle: title, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        NSApp.mainMenu = bar
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        menus()
        let frame = NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1280,height:840)
        let size = NSSize(width:min(1230,frame.width-40),height:min(910,frame.height-58))
        window = NSWindow(contentRect:NSRect(origin:.zero,size:size),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.title = "Oddword"
        window.minSize = NSSize(width:520,height:510)
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.center()
        let stack = NSStackView()
        stack.orientation = .vertical
        stack.spacing = 0
        stack.alignment = .width
        let config = WKWebViewConfiguration()
        config.preferences.isElementFullscreenEnabled = true
        web = WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate = self
        status.font = .systemFont(ofSize:13,weight:.medium)
        status.lineBreakMode = .byTruncatingMiddle
        let copy = NSButton(title:"Kopijuoti nuorodą",target:self,action:#selector(copyURL))
        copy.image = NSImage(systemSymbolName:"doc.on.doc",accessibilityDescription:nil)
        copy.imagePosition = .imageLeading
        let reconnect = NSButton(title:"Grąžinti žaidėją",target:self,action:#selector(reconnectPlayer))
        reconnect.image = NSImage(systemSymbolName:"person.badge.plus",accessibilityDescription:nil)
        reconnect.imagePosition = .imageLeading
        status.setContentCompressionResistancePriority(.defaultLow, for:.horizontal)
        let footer = NSStackView(views:[status,NSView(),reconnect,copy])
        footer.edgeInsets = NSEdgeInsets(top:6,left:16,bottom:6,right:14)
        stack.addArrangedSubview(web)
        stack.addArrangedSubview(footer)
        window.contentView = stack
        window.setContentSize(size)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        launchRoom()
    }

    @objc func copyURL() {
        guard !address.isEmpty else { NSSound.beep(); return }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(address, forType:.string)
        status.stringValue = "Nukopijuota  ·  " + address
    }
    @objc func reconnectPlayer() {
        web.evaluateJavaScript("""
            (() => {
              if (document.querySelector('dialog[open]')) return;
              const button=document.querySelector('[data-act=restoreDialog]');
              if (button) button.click();
              else toast(t('No players to reconnect yet.'));
            })()
            """)
    }
    @objc func refresh() { web.reload() }
    private func launchRoom() {
        let root = Bundle.main.resourceURL!.appendingPathComponent("game")
        let task = Process()
        task.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/node")
        task.arguments = [root.appendingPathComponent("server.cjs").path,"--desktop"]
        task.currentDirectoryURL = root
        task.environment = ["ODDWORD_PORT":String(port),"PATH":"/usr/bin:/bin","HOME":NSHomeDirectory()]
        let input = Pipe(), output = Pipe()
        parentPipe = input
        task.standardInput = input
        task.standardOutput = output
        task.standardError = FileHandle.standardError
        task.terminationHandler = { [weak self] task in
            DispatchQueue.main.async {
                guard let self, !self.quitting, self.service === task else { return }
                if task.terminationStatus == 98 && self.port < 3230 {
                    self.port += 1
                    self.launchRoom()
                } else { self.failed("Kambario serveris sustojo.") }
            }
        }
        service = task
        do { try task.run() } catch { failed(error.localizedDescription); return }
        // Only connect after this process has successfully bound its own port.
        DispatchQueue.global().async { [weak self] in
            let data = output.fileHandleForReading.availableData
            guard let url = String(data:data,encoding:.utf8)?.trimmingCharacters(in:.whitespacesAndNewlines),
                  url.hasPrefix("http://") else { return }
            DispatchQueue.main.async {
                guard let self, self.service === task, task.isRunning else { return }
                self.address = url
                self.status.stringValue = "Prisijungti per Wi-Fi  ·  " + url
                self.web.load(URLRequest(url:URL(string:"http://127.0.0.1:\(self.port)/host")!))
            }
        }
    }

    private func failed(_ message:String) {
        let alert = NSAlert()
        alert.messageText = "Nepavyko paleisti žaidimo"
        alert.informativeText = message
        alert.runModal()
        NSApp.terminate(nil)
    }
    func webView(_ view:WKWebView, decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        let url = action.request.url
        decisionHandler(url?.host == "127.0.0.1" && url?.port == port && url?.scheme == "http" ? .allow : .cancel)
    }
    #if SELFTEST
    func webView(_ view:WKWebView, didFinish navigation:WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline:.now()+2.0) {
            view.evaluateJavaScript("document.querySelector('.qr img')?.naturalWidth > 0 && !!document.querySelector('[data-act=start]') && !!document.querySelector('.room')") { result, error in
                print("Verified host controls and QR:",result ?? "none",error as Any,"frame",view.frame)
                view.takeSnapshot(with:nil) { image,error in
                    if let image, let data=image.tiffRepresentation, let rep=NSBitmapImageRep(data:data), let png=rep.representation(using:.png,properties:[:]) {
                        try? png.write(to:URL(fileURLWithPath:CommandLine.arguments[1]))
                    }
                    self.quitting = true
                    self.service?.terminate()
                    exit((result as? Bool)==true && image != nil ? 0 : 1)
                }
            }
        }
    }
    #endif
    func webViewWebContentProcessDidTerminate(_ view:WKWebView) { view.reload() }
    func windowShouldClose(_ sender:NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }
    func applicationShouldTerminate(_ sender:NSApplication) -> NSApplication.TerminateReply {
        if service?.isRunning == true {
            let alert=NSAlert()
            alert.messageText="Uždaryti kambarį?"
            alert.informativeText="Žaidimas baigsis ir visi žaidėjai bus atjungti."
            alert.addButton(withTitle:"Tęsti žaidimą")
            alert.addButton(withTitle:"Uždaryti")
            if alert.runModal() == .alertFirstButtonReturn {return .terminateCancel}
        }
        quitting = true
        try? parentPipe?.fileHandleForWriting.close()
        if service?.isRunning == true { service?.terminate() }
        return .terminateNow
    }
}
