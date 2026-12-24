import SwiftUI

@main
struct SlateApp: App {
    @State private var store = Store()

    var body: some Scene {
        WindowGroup {
            TabView {
                DayView()
                    .tabItem { Label("Calendar", systemImage: "calendar") }
                Text("Shifts (next slice)")
                    .tabItem { Label("Shifts", systemImage: "briefcase") }
                Text("Settings (next slice)")
                    .tabItem { Label("Settings", systemImage: "gearshape") }
            }
            .environment(store)
        }
    }
}
