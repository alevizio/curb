import AppIntents
import CoreLocation
import UIKit
import UserNotifications

// Auto-save where you park (1.0.6): two App Intents that a Shortcuts automation runs with no tap. Save Parking Spot runs
// when the car's CarPlay or Bluetooth disconnects, Clear Parking Spot when it connects again. Save sends the spot once to
// /api/parked-ios, which turns the nearest swept block into the car's own sweep-alert watch on this iPhone's push token
// (the server keeps the block, never the coordinates), and shows what it found as a notification. Clear turns that watch
// off. The Sweep alerts panel sets it up and shows the saved spot through AutoParkBridge (ContentView.swift).

/// What this iPhone keeps for auto-park: its APNs token (the intents run with no page to ask) and the last saved spot.
enum CurbDevice {
    private static let tokenKey = "curbApnsToken"
    private static let carKey = "curbCarSpot"
    private static let styleKey = "curbAlertStyle"

    static var apnsToken: String? { UserDefaults.standard.string(forKey: tokenKey) }
    static func saveToken(_ hex: String) { UserDefaults.standard.set(hex, forKey: tokenKey) }

    /// The page's Intensity and Voice (the Sweep alerts panel hands them over), sent with each park so the car's alerts
    /// follow them like every curb's. The server keeps only values it knows.
    static var style: [String: String] { UserDefaults.standard.dictionary(forKey: styleKey) as? [String: String] ?? [:] }
    static func saveStyle(level: String, voice: String) {
        let word = { (s: String) in !s.isEmpty && s.count <= 16 && s.allSatisfy(\.isLetter) }
        guard word(level), word(voice) else { return }
        UserDefaults.standard.set(["level": level, "voice": voice], forKey: styleKey)
    }

    static var car: CarSpot? {
        guard let data = UserDefaults.standard.data(forKey: carKey) else { return nil }
        return try? JSONDecoder().decode(CarSpot.self, from: data)
    }
    static func saveCar(_ car: CarSpot?) {
        if let car, let data = try? JSONEncoder().encode(car) { UserDefaults.standard.set(data, forKey: carKey) }
        else { UserDefaults.standard.removeObject(forKey: carKey) }
    }
}

/// The block the car was last saved on, as the server named it. `covered`: alerts were already on for that side from its
/// sheet, so the car's watch stayed off and that watch alerts instead.
struct CarSpot: Codable, Sendable {
    var corridor: String
    var limits: String
    var blockside: String
    var cnn: String
    var sideKey: String
    var nextSweepISO: String
    var url: String
    var covered: Bool
    var savedAt: Date

    /// For the page (AutoParkBridge): plain JSON values, savedAt in epoch milliseconds.
    var page: [String: Any] {
        ["corridor": corridor, "limits": limits, "blockside": blockside, "cnn": cnn, "sideKey": sideKey,
         "nextSweepISO": nextSweepISO, "url": url, "covered": covered, "savedAt": Int(savedAt.timeIntervalSince1970 * 1000)]
    }
}

/// Why an intent stopped. Shortcuts shows the text when an automation fails.
enum ParkingError: Error, CustomLocalizedStringResourceConvertible {
    case noToken, noLocationAccess, noFix, outsideSF, noBlock, full, busy, failed(String)

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .noToken: "Turn on notifications for CURB in its Sweep alerts screen first, so it can alert you about this spot."
        case .noLocationAccess: "CURB needs location access. In Settings, set CURB's Location to While Using the App, then try again."
        case .noFix: "CURB couldn't get an accurate location here. Try again in a minute."
        case .outsideSF: "CURB saves parking spots in San Francisco for now."
        case .noBlock: "CURB found no street cleaning on this block."
        case .full: "You have 5 of 5 alerts on. Turn one off in CURB's Sweep alerts screen to save this spot."
        case .busy: "CURB saved a spot less than a minute ago. Try again in a minute."
        case .failed(let why): "CURB couldn't save the spot (\(why)). Try again."
        }
    }
}

struct ParkResult: Sendable {
    let title: String
    let body: String
    let car: CarSpot
}

/// The calls to /api/parked-ios.
enum ParkingService {
    private static let endpoint = URL(string: "https://curb.guide/api/parked-ios")!

    static func park(at coordinate: CLLocationCoordinate2D) async throws -> ParkResult {
        guard let token = CurbDevice.apnsToken else { throw ParkingError.noToken }
        var body: [String: Any] = ["token": token, "lat": coordinate.latitude, "lng": coordinate.longitude]
        for (key, value) in CurbDevice.style { body[key] = value }
        let (status, json) = try await post(body)
        let error = json["error"] as? String
        switch status {
        case 200:
            guard json["ok"] as? Bool == true, let spot = json["spot"] as? [String: Any] else { throw ParkingError.noBlock }
            let text = { (key: String) in spot[key] as? String ?? "" }
            let car = CarSpot(corridor: text("corridor"), limits: text("limits"), blockside: text("blockside"), cnn: text("cnn"),
                              sideKey: text("sideKey"), nextSweepISO: text("nextSweepISO"), url: json["url"] as? String ?? "/",
                              covered: json["covered"] as? Bool ?? false, savedAt: Date())
            return ParkResult(title: json["title"] as? String ?? "🚗 Parked", body: json["body"] as? String ?? car.corridor, car: car)
        case 400 where error == "outside SF": throw ParkingError.outsideSF
        case 409: throw ParkingError.full
        case 429: throw ParkingError.busy
        default: throw ParkingError.failed(error ?? "HTTP \(status)")
        }
    }

    /// The car drove off. The saved spot is forgotten here even if the server can't be reached: the car has left it
    /// either way, and a failed clear only leaves the old block's alerts on until the next park moves them.
    static func clear() async {
        CurbDevice.saveCar(nil)
        guard let token = CurbDevice.apnsToken else { return }
        _ = try? await post(["token": token, "clear": true])
    }

    private static func post(_ body: [String: Any]) async throws -> (Int, [String: Any]) {
        var req = URLRequest(url: endpoint, timeoutInterval: 20)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
            return ((resp as? HTTPURLResponse)?.statusCode ?? 0, json)
        } catch {
            throw ParkingError.failed(error.localizedDescription)
        }
    }
}

/// One location fix for Save Parking Spot when the automation passes none: the first one within 25 m, else the best one
/// within 75 m after 10 seconds. Needs location access already granted (an intent can't ask).
@MainActor
final class OneShotLocation: NSObject, @preconcurrency CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<CLLocation, Error>?
    private var best: CLLocation?
    private var deadline: Task<Void, Never>?

    func current() async throws -> CLLocation {
        let status = manager.authorizationStatus
        guard status == .authorizedWhenInUse || status == .authorizedAlways else { throw ParkingError.noLocationAccess }
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            manager.startUpdatingLocation()
            deadline = Task { [weak self] in
                try? await Task.sleep(for: .seconds(10))
                self?.finish()
            }
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for fix in locations where fix.horizontalAccuracy >= 0 && -fix.timestamp.timeIntervalSinceNow < 60 {
            if best.map({ fix.horizontalAccuracy < $0.horizontalAccuracy }) ?? true { best = fix }
        }
        if let best, best.horizontalAccuracy <= 25 { finish() }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if (error as? CLError)?.code == .locationUnknown { return }   // transient: keep trying until the deadline
        finish()
    }

    private func finish() {
        deadline?.cancel()
        manager.stopUpdatingLocation()
        guard let continuation else { return }
        self.continuation = nil
        if let best, best.horizontalAccuracy <= 75 { continuation.resume(returning: best) }
        else { continuation.resume(throwing: ParkingError.noFix) }
    }
}

/// "I moved my car" on a sweep alert (1.0.9). Every sweep push carries `category: curb-sweep` (builds before 1.0.9 ignore it)
/// and, beside the alert, the sweep it is about and the side (api/send-notifications.js). The button runs in the background,
/// from the lock screen too (no Face ID: muting one sweep isn't worth one). It posts the mute the way the page's banner does
/// (api/_moved.js: that sweep's other alerts stop, the forever-watch stays; the car's own watch is turned off instead, as Clear
/// Parking Spot does), forgets the saved spot when it is on that side, and removes that sweep's delivered alerts for the side.
/// A note shows only when CURB couldn't be reached; its tap opens the map, whose banner offers the button again.
enum MovedAction {
    static let category = "curb-sweep"
    static let identifier = "curb.moved"

    static var categories: Set<UNNotificationCategory> {
        let moved = UNNotificationAction(identifier: identifier, title: "I moved my car", options: [])
        return [UNNotificationCategory(identifier: category, actions: [moved], intentIdentifiers: [], options: [])]
    }

    /// What a sweep push carries for the button, as plain strings (read before the app goes to work in the background).
    struct Push: Sendable {
        let sweep: String
        let side: [String: String]
        let car: Bool
        let url: String

        init?(_ userInfo: [AnyHashable: Any]) {
            guard let sweep = userInfo["sweep"] as? String, let raw = userInfo["side"] as? [String: Any] else { return nil }
            var side: [String: String] = [:]
            for (key, value) in raw { if let text = value as? String { side[key] = text } }
            guard let cnn = side["cnn"], !cnn.isEmpty else { return nil }
            self.sweep = sweep
            self.side = side
            self.car = (userInfo["car"] as? Int) == 1
            self.url = userInfo["url"] as? String ?? "/"
        }

        func sameSweep(_ other: Push) -> Bool {
            other.sweep == sweep && other.side["cnn"] == side["cnn"] && other.side["sideKey"] == side["sideKey"]
        }

        /// The saved spot (Save Parking Spot) is on this side.
        func names(_ car: CarSpot) -> Bool {
            car.cnn == side["cnn"] && (car.sideKey == side["sideKey"] || (!car.blockside.isEmpty && car.blockside == side["blockside"]))
        }
    }

    static func run(_ push: Push) async {
        guard let token = CurbDevice.apnsToken else { await couldNotReach(push); return }
        var spot: [String: Any] = push.side
        spot["moved"] = true
        spot["sweep"] = push.sweep
        guard let state = await post(["token": token, "platform": "ios", "bundleId": "guide.curb.ios", "spot": spot]) else {
            await couldNotReach(push); return
        }
        // the car left this curb: its saved spot goes (the little car on the page with it)
        if state == "cleared" || push.car || CurbDevice.car.map(push.names) == true { CurbDevice.saveCar(nil) }
        let center = UNUserNotificationCenter.current()
        let delivered = await center.deliveredNotifications()
        let ids = delivered.filter { Push($0.request.content.userInfo)?.sameSweep(push) == true }.map(\.request.identifier)
        center.removeDeliveredNotifications(withIdentifiers: ids)
    }

    /// The server's state ("muted", "cleared", "over"; "not-found" when alerts are already off on that side, so there is
    /// nothing to stop), or nil when CURB couldn't be reached or refused.
    private static func post(_ body: [String: Any]) async -> String? {
        guard let url = URL(string: "https://curb.guide/api/save-ios-subscription"),
              let data = try? JSONSerialization.data(withJSONObject: body) else { return nil }
        var req = URLRequest(url: url, timeoutInterval: 20)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = data
        guard let answer = try? await URLSession.shared.data(for: req) else { return nil }
        let status = (answer.1 as? HTTPURLResponse)?.statusCode ?? 0
        if status == 404 { return "not-found" }
        guard (200...299).contains(status) else { return nil }
        let json = (try? JSONSerialization.jsonObject(with: answer.0)) as? [String: Any]
        return json?["state"] as? String ?? "muted"
    }

    private static func couldNotReach(_ push: Push) async {
        let content = UNMutableNotificationContent()
        content.title = "Couldn't reach CURB"
        content.body = "Open CURB to try again."
        content.threadIdentifier = "curb-moved"
        content.userInfo = ["url": push.url, "tag": "curb-moved"]
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "curb-moved", content: content, trigger: nil))
    }
}

/// The confirmation, as a notification: a tap opens the block (AppDelegate routes `url`). It replaces the previous one.
enum ParkingNotice {
    static func post(_ result: ParkResult) async {
        let content = UNMutableNotificationContent()
        content.title = result.title
        content.body = result.body
        content.sound = .default
        content.threadIdentifier = "curb-parked"
        content.userInfo = ["url": result.car.url, "tag": "curb-parked"]
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "curb-parked", content: content, trigger: nil))
    }
}

struct SaveParkingSpotIntent: AppIntent {
    static let title: LocalizedStringResource = "Save Parking Spot"
    static let description = IntentDescription("Saves the San Francisco block where you parked and turns on its street cleaning alerts. Run it from an automation when your car's CarPlay or Bluetooth disconnects.")
    static let openAppWhenRun = false

    @Parameter(title: "Location", description: "Leave it empty and CURB uses where your iPhone is.")
    var location: CLPlacemark?

    // Reads complete as it is: Location waits under the action's expand arrow, so nobody thinks it must be filled in.
    static var parameterSummary: some ParameterSummary {
        Summary("Save parking spot") { \.$location }
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let fix: CLLocation
        if let given = location?.location { fix = given } else { fix = try await OneShotLocation().current() }
        let result = try await ParkingService.park(at: fix.coordinate)
        CurbDevice.saveCar(result.car)
        await ParkingNotice.post(result)
        return .result(dialog: "\(result.body)")
    }
}

struct ClearParkingSpotIntent: AppIntent {
    static let title: LocalizedStringResource = "Clear Parking Spot"
    static let description = IntentDescription("Turns off the alerts for the spot CURB saved when you parked. Run it from an automation when your car's CarPlay or Bluetooth connects.")
    static let openAppWhenRun = false

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await ParkingService.clear()
        return .result(dialog: "Parking spot cleared.")
    }
}

/// Puts both actions in Shortcuts (and Siri) as soon as the app is installed, with no setup in the app.
struct CurbShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: SaveParkingSpotIntent(),
                    phrases: ["Save my parking spot in \(.applicationName)", "I parked with \(.applicationName)"],
                    shortTitle: "Save Parking Spot", systemImageName: "car.fill")
        AppShortcut(intent: ClearParkingSpotIntent(),
                    phrases: ["Clear my parking spot in \(.applicationName)"],
                    shortTitle: "Clear Parking Spot", systemImageName: "car")
    }
}

extension UNAuthorizationStatus {
    /// Notifications can reach the user, so a push token is worth having (the AppDelegate and AutoPark.prepare).
    var allowsNotifications: Bool { self == .authorized || self == .provisional || self == .ephemeral }
}

/// The Sweep alerts panel's side of auto-park (AutoParkBridge): what's allowed, and asking for what isn't decided yet.
@MainActor
enum AutoPark {
    static func status() async -> [String: Any] {
        let notifications = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        var out: [String: Any] = [
            "notifications": name(notifications),
            "location": name(CLLocationManager().authorizationStatus),
            "token": CurbDevice.apnsToken != nil,
        ]
        if let car = CurbDevice.car { out["car"] = car.page }
        return out
    }

    /// Asks for notifications and location if the user hasn't decided yet, and registers for a push token (the
    /// AppDelegate keeps it), so the first automation run can save the spot. → status()
    static func prepare() async -> [String: Any] {
        let center = UNUserNotificationCenter.current()
        if await center.notificationSettings().authorizationStatus == .notDetermined {
            _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        }
        if await center.notificationSettings().authorizationStatus.allowsNotifications {
            UIApplication.shared.registerForRemoteNotifications()
            for _ in 0..<20 where CurbDevice.apnsToken == nil { try? await Task.sleep(for: .milliseconds(250)) }
        }
        if CLLocationManager().authorizationStatus == .notDetermined { await LocationAsk().whenInUse() }
        return await status()
    }

    private static func name(_ s: UNAuthorizationStatus) -> String {
        switch s {
        case .authorized: "authorized"
        case .denied: "denied"
        case .provisional: "provisional"
        case .ephemeral: "ephemeral"
        default: "notDetermined"
        }
    }

    private static func name(_ s: CLAuthorizationStatus) -> String {
        switch s {
        case .authorizedWhenInUse: "whenInUse"
        case .authorizedAlways: "always"
        case .denied: "denied"
        case .restricted: "restricted"
        default: "notDetermined"
        }
    }
}

/// The While Using location prompt, answered (or given up on after 60 seconds).
@MainActor
private final class LocationAsk: NSObject, @preconcurrency CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<Void, Never>?

    func whenInUse() async {
        manager.delegate = self
        await withCheckedContinuation { continuation in
            self.continuation = continuation
            manager.requestWhenInUseAuthorization()
            Task { [weak self] in
                try? await Task.sleep(for: .seconds(60))
                self?.done()
            }
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if manager.authorizationStatus != .notDetermined { done() }
    }

    private func done() {
        continuation?.resume()
        continuation = nil
    }
}
