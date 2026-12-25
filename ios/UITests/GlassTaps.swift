import XCTest

/// The native glass bars over the web page: they take their own taps, everything
/// else still reaches the page, and they leave while a sheet is open.
final class GlassTaps: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.egenesio.slate")
    private let patience: TimeInterval = 60

    override func setUp() {
        continueAfterFailure = false
        app.launchEnvironment["SLATE_DATA"] = ProcessInfo.processInfo.environment["SLATE_DATA"] ?? ""
        app.launch()
        XCTAssertTrue(tab("Calendar").waitForExistence(timeout: patience), "no native tab bar")
    }

    private func tab(_ name: String) -> XCUIElement { app.tabBars.buttons[name] }
    private func page(_ name: String) -> XCUIElement { app.webViews.buttons[name].firstMatch }

    private func see(_ element: XCUIElement, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: patience), "\(what) did not appear", file: file, line: line)
    }

    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    func testBars() {
        // Tabs
        tab("Shifts").tap()
        see(app.webViews.staticTexts["Ward rota"].firstMatch, "the Shifts tab")
        picture("shifts")

        // A top button opens a sheet; the tab bar leaves and comes back
        app.buttons["New shift"].firstMatch.tap()
        see(page("Close"), "the sheet")
        expectation(for: NSPredicate(format: "exists == false OR isHittable == false"), evaluatedWith: tab("Shifts"))
        waitForExpectations(timeout: 15)
        picture("sheet")
        page("Close").tap()
        expectation(for: NSPredicate(format: "exists == true AND isHittable == true"), evaluatedWith: tab("Shifts"))
        waitForExpectations(timeout: 15)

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
        see(app.webViews.staticTexts["Earnings"].firstMatch, "the Summary tab")
        app.swipeUp()
        picture("scrolled")
    }
}
