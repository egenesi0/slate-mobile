import SwiftUI

/// One day: its shifts and blocks, in time order.
struct DayView: View {
    @Environment(Store.self) private var store
    @State private var day = Calendar.current.startOfDay(for: .now)

    var body: some View {
        NavigationStack {
            List {
                Section {
                    DatePicker("Day", selection: $day, displayedComponents: .date)
                        .datePickerStyle(.compact)
                }
                Section("Shifts") {
                    ForEach(store.shifts(on: day)) { shift in
                        ShiftRow(shift: shift)
                    }
                }
                Section("Blocks") {
                    ForEach(store.blocks(on: day)) { block in
                        BlockRow(block: block)
                    }
                }
            }
            .navigationTitle(day.formatted(date: .complete, time: .omitted))
        }
    }
}

private struct ShiftRow: View {
    let shift: Shift

    var body: some View {
        HStack {
            Capsule()
                .fill(Color(hex: shift.colorHex))
                .frame(width: 6)
            VStack(alignment: .leading) {
                Text(shift.title).font(.headline)
                Text("\(timeText(shift.startHour, shift.startMinute))–\(timeText(shift.endHour, shift.endMinute))")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

private struct BlockRow: View {
    let block: Block

    var body: some View {
        HStack {
            Capsule()
                .fill(Color(hex: block.colorHex))
                .frame(width: 6)
            VStack(alignment: .leading) {
                Text(block.title).font(.headline)
                Text("\(timeText(block.startHour, block.startMinute)) · \(block.durationMinutes) min")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

private func timeText(_ hour: Int, _ minute: Int) -> String {
    String(format: "%02d:%02d", hour, minute)
}
