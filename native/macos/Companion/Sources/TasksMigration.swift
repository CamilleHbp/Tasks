import Foundation

/// Import once before the helper can create an empty replica. A failed copy
/// leaves the original intact and never exposes a partial database.
enum TasksMigration {
    static func run(support: URL) throws {
        let fm = FileManager.default
        for (old, new) in [("VerveTwoDo Widgets", "Tasks Widgets"), ("VerveTwoDoWidget", "TasksWidget")] {
            let source = support.appendingPathComponent(old)
            let destination = support.appendingPathComponent(new)
            guard !fm.fileExists(atPath: destination.path), fm.fileExists(atPath: source.path) else { continue }
            let staged = support.appendingPathComponent(".tasks-import-" + UUID().uuidString)
            defer { try? fm.removeItem(at: staged) }
            try fm.copyItem(at: source, to: staged)
            try fm.moveItem(at: staged, to: destination)
        }
        let defaults = UserDefaults.standard
        if !defaults.bool(forKey: "tasksImportedPreferences") {
            let old = defaults.persistentDomain(forName: "studio.camille.vervetwodo.widgets") ?? [:]
            for (key, value) in old where defaults.object(forKey: key) == nil {
                defaults.set(value, forKey: key)
            }
            defaults.set(true, forKey: "tasksImportedPreferences")
        }
    }
}
