import Foundation
import Darwin

enum BundleInstallation {
    static let name = "Tasks Widgets.app"
    static let legacyName = "VerveTwoDo Widgets.app"
    static let identifier = "studio.camille.tasks.widgets"

    static func isOurApp(_ url: URL) -> Bool {
        guard let id = Bundle(url: url)?.bundleIdentifier else { return false }
        return id == identifier || id == "studio.camille.vervetwodo.widgets"
    }

    static func folder(system: URL, user: URL) -> URL {
        for folder in [system, user] {
            for filename in [name, legacyName] {
                if isOurApp(folder.appendingPathComponent(filename)) {
                    return folder
                }
            }
        }
        return user
    }

    /// Stage the entire signed app on the destination volume before touching an installed copy.
    static func install(from source: URL, in folder: URL) throws -> URL {
        let fm = FileManager.default
        let target = folder.appendingPathComponent(name, isDirectory: true)
        let legacy = folder.appendingPathComponent(legacyName, isDirectory: true)
        guard Bundle(url: source)?.bundleIdentifier == identifier else { throw CocoaError(.fileReadCorruptFile) }
        try fm.createDirectory(at: folder, withIntermediateDirectories: true)
        // A released updater has already replaced and verified the app at this location.
        // Rename that same directory so Finder aliases can follow it to its new name.
        if source.standardizedFileURL == legacy.standardizedFileURL,
           (try source.resourceValues(forKeys: [.isSymbolicLinkKey])).isSymbolicLink != true {
            if renamex_np(legacy.path, target.path, UInt32(RENAME_EXCL)) == 0 { return target }
            if errno != EEXIST { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        }
        let staging = folder.appendingPathComponent(".tasks-widgets-" + UUID().uuidString)
        try fm.createDirectory(at: staging, withIntermediateDirectories: false)
        defer { try? fm.removeItem(at: staging) }
        let candidate = staging.appendingPathComponent(name)
        try fm.copyItem(at: source.resolvingSymlinksInPath(), to: candidate)
        let replacing = fm.fileExists(atPath: target.path)
        if replacing {
            guard isOurApp(target),
                  (try target.resourceValues(forKeys: [.isSymbolicLinkKey])).isSymbolicLink != true
            else { throw CocoaError(.fileWriteFileExists) }
        }
        // EXCL also protects a broken symlink or a destination created during the copy.
        let flags = UInt32(replacing ? RENAME_SWAP : RENAME_EXCL)
        guard renamex_np(candidate.path, target.path, flags) == 0 else {
            throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
        }
        if isOurApp(legacy) {
            try fm.moveItem(at: legacy, to: staging.appendingPathComponent(legacyName))
        }
        return target
    }

    static var defaultFolder: URL {
        folder(system: URL(fileURLWithPath: "/Applications", isDirectory: true),
               user: FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Applications", isDirectory: true))
    }
}
