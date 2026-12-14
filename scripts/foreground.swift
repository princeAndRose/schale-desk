import AppKit

// Observe only the active application's bundle ID. No window titles, accessibility
// inspection, keyboard events, screenshots, disk logs, or network access.
func report(_ application: NSRunningApplication?) {
    let id = application?.bundleIdentifier ?? ""
    FileHandle.standardOutput.write(Data((id + "\n").utf8))
}
report(NSWorkspace.shared.frontmostApplication)
let observer = NSWorkspace.shared.notificationCenter.addObserver(
    forName: NSWorkspace.didActivateApplicationNotification,
    object: nil,
    queue: .main
) { notification in
    report(notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication)
}
RunLoop.main.run()
