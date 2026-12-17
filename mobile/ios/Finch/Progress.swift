import Foundation

struct ProgressStore {
    enum Problem: Error { case invalidProgress }
    let directory: URL
    var file: URL { directory.appendingPathComponent("progress.json") }

    init(root: URL) throws {
        var folder = root.appendingPathComponent("Finch", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try folder.setResourceValues(flags)
        directory = folder
    }

    func read() throws -> Data {
        guard FileManager.default.fileExists(atPath: file.path) else { return Data() }
        let data = try Data(contentsOf: file)
        try validate(data)
        return data
    }

    func save(_ text: String) throws {
        let data = Data(text.utf8)
        try validate(data)
        #if os(iOS)
        try data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        #else
        try data.write(to: file, options: [.atomic])
        #endif
    }

    private func validate(_ data: Data) throws {
        guard data.count <= 8 * 1024 * 1024,
              let value = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              value["levels"] is [String: Any] else { throw Problem.invalidProgress }
    }
}
