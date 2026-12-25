import XCTest

/// The native glass bars over the web page: they take their own taps, everything
/// else still reaches the page, and they leave while a sheet is open.
final class GlassTaps: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.egenesio.slate")
    private let patience: TimeInterval = 40

    override func setUp() {
        continueAfterFailure = false
        app.launchEnvironment["SLATE_DATA"] = ProcessInfo.processInfo.environment["SLATE_DATA"] ?? ""
        app.launch()
        XCTAssertTrue(tab("Calendar").waitForExistence(timeout: patience), "no native tab bar")
    }

    private func tab(_ name: String) -> XCUIElement { app.tabBars.buttons[name] }
    private func page(_ name: String) -> XCUIElement { app.webViews.buttons[name].firstMatch }

    /// Anything on the page whose label holds this text: a row reads as one button, title and details together.
    private func text(_ part: String) -> XCUIElement {
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    private func becomes(_ condition: String, _ element: XCUIElement, within seconds: TimeInterval = 20) -> Bool {
        XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: condition), object: element)], timeout: seconds) == .completed
    }

    private func see(_ element: XCUIElement, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: patience), "\(what) did not appear", file: file, line: line)
    }

    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    /// The app takes no touches until its launch screen has faded, a while on a slow
    /// machine: only this first tap may need another go. All the others must work at once.
    private func firstTap(_ name: String) {
        let start = Date()
        for attempt in 1...8 {
            tab(name).tap()
            if becomes("isSelected == true", tab(name), within: 5) {
                print("FIRST TAP: worked at attempt \(attempt), after \(Int(Date().timeIntervalSince(start))) s")
                return
            }
            picture("lost-tap-\(attempt)")
        }
        XCTFail("\(name) never took the tap")
    }

    /// The keyboard must not push the sheet up under the status bar.
    private func underTheClock(line: UInt = #line) {
        XCTAssertTrue(becomes("exists == true", app.keyboards.firstMatch), "no keyboard", line: line)
        XCTAssertGreaterThan(page("Close").frame.minY, 54, "the sheet is under the clock", line: line)
    }

    func testBars() {
        // Tabs
        firstTap("Shifts")
        see(text("Ward rota"), "the Shifts tab")
        picture("shifts")

        // A top button opens a sheet; the tab bar leaves and comes back
        app.buttons["New shift"].firstMatch.tap()
        see(page("Close"), "the sheet")
        XCTAssertTrue(becomes("exists == false OR isHittable == false", tab("Shifts")), "the tab bar stayed over the sheet")
        underTheClock()
        picture("sheet")
        page("Close").tap()
        XCTAssertTrue(becomes("exists == true AND isHittable == true", tab("Shifts")), "the tab bar did not come back")

        // Writing at the bottom of a sheet: the field stays above the keyboard
        tab("Calendar").tap()
        see(app.buttons["Add a block or a shift"].firstMatch, "the add button")
        app.buttons["Add a block or a shift"].firstMatch.tap()
        see(text("New block"), "the add sheet")
        text("New block").tap()
        let notes = app.webViews.textViews.firstMatch
        see(notes, "the notes field")
        XCTAssertTrue(becomes("exists == true", app.keyboards.firstMatch), "no keyboard")
        // The sheet scrolls under the finger until the field shows above the keyboard's own bar.
        let screen = app.coordinate(withNormalizedOffset: .zero)
        for _ in 1...5 where notes.frame.maxY > app.keyboards.firstMatch.frame.minY - 110 {
            screen.withOffset(CGVector(dx: 200, dy: 440)).press(forDuration: 0.05, thenDragTo: screen.withOffset(CGVector(dx: 200, dy: 180)))
        }
        notes.tap()
        notes.typeText("Room 4")
        picture("notes")
        XCTAssertLessThanOrEqual(notes.frame.maxY, app.keyboards.firstMatch.frame.minY, "the notes are under the keyboard")
        underTheClock()
        page("Close").tap()
        XCTAssertTrue(becomes("exists == true AND isHittable == true", tab("Settings")), "the tab bar did not come back")

        // The page under the bars still takes taps, and the back button works
        tab("Settings").tap()
        let row = app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Appearance'")).firstMatch
        see(row, "the Settings tab")
        row.tap()
        see(app.buttons["Back"].firstMatch, "the back button")
        picture("subpage")
        app.buttons["Back"].firstMatch.tap()
        see(row, "Settings again")
        XCTAssertFalse(app.buttons["Back"].firstMatch.waitForExistence(timeout: 2), "the back button stayed")

        // Scrolling with the finger on the page
        tab("Summary").tap()
        see(text("Earnings"), "the Summary tab")
        app.swipeUp()
        picture("scrolled")
    }
}
