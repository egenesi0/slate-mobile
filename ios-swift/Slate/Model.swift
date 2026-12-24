import Foundation

/// The icon a shift shows. Keys match the Android app's stored values.
enum ShiftIcon: String, Codable, CaseIterable {
    case day, early, afternoon, night, flexible
}

/// A time block on one day (study, work, lessons, anything else).
struct Block: Identifiable, Codable, Equatable {
    var id = UUID()
    var title: String
    /// Start of the day the block is on.
    var day: Date
    var startHour: Int
    var startMinute: Int
    var durationMinutes: Int
    var colorHex: String

    var startMinutes: Int { startHour * 60 + startMinute }
    var endMinutes: Int { startMinutes + durationMinutes }
}

/// A shift placed on one day. Shifts can run past midnight.
struct Shift: Identifiable, Codable, Equatable {
    var id = UUID()
    var title: String
    /// Start of the day the shift starts on.
    var day: Date
    var startHour: Int
    var startMinute: Int
    var endHour: Int
    var endMinute: Int
    var breakMinutes: Int = 0
    var colorHex: String
    var icon: ShiftIcon = .day

    /// Minutes from midnight of `day`; the end may exceed 1440 for overnight shifts.
    var startMinutes: Int { startHour * 60 + startMinute }
    var endMinutes: Int {
        let end = endHour * 60 + endMinute
        return end <= startMinutes ? end + 24 * 60 : end
    }
}

/// Everything Slate stores on the device.
struct SlateData: Codable, Equatable {
    var blocks: [Block] = []
    var shifts: [Shift] = []
}
