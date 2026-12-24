import Foundation
import Observation

/// Keeps the planner's data on the device, as one JSON file in Application Support.
/// There is no server: nothing leaves the phone.
@Observable
final class Store {
    private(set) var data = SlateData()
    private let fileURL: URL

    init(directory: URL? = nil) {
        let base = directory
            ?? (try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
            ?? FileManager.default.temporaryDirectory
        fileURL = base.appendingPathComponent("slate.json")
        load()
    }

    func blocks(on day: Date) -> [Block] {
        data.blocks
            .filter { Calendar.current.isDate($0.day, inSameDayAs: day) }
            .sorted { $0.startMinutes < $1.startMinutes }
    }

    func shifts(on day: Date) -> [Shift] {
        data.shifts
            .filter { Calendar.current.isDate($0.day, inSameDayAs: day) }
            .sorted { $0.startMinutes < $1.startMinutes }
    }

    func add(_ block: Block) {
        data.blocks.append(block)
        save()
    }

    func add(_ shift: Shift) {
        data.shifts.append(shift)
        save()
    }

    private func load() {
        guard let raw = try? Data(contentsOf: fileURL) else { return }
        do {
            data = try JSONDecoder().decode(SlateData.self, from: raw)
        } catch {
            // Keep the unreadable file so no data is lost, then start empty.
            let backup = fileURL.deletingLastPathComponent().appendingPathComponent("slate-unreadable.json")
            try? FileManager.default.removeItem(at: backup)
            try? FileManager.default.moveItem(at: fileURL, to: backup)
            data = SlateData()
        }
    }

    private func save() {
        do {
            let raw = try JSONEncoder().encode(data)
            try raw.write(to: fileURL, options: .atomic)
        } catch {
            assertionFailure("Could not save Slate data: \(error)")
        }
    }
}
