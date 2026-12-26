import SwiftUI
import WidgetKit

/// "Today 12:40–13:25, Seğmenler Parkı" without opening the app. The background check writes the next two days in the user's
/// language (app/src/app/core/morning.ts); AppDelegate hands them over through the app group.
struct SunText: Decodable {
    struct Day: Decodable {
        let to: Double
        let span: String
        let line: String
        var end: Date { Date(timeIntervalSince1970: to / 1000) }
    }
    let today: String
    let tomorrow: String
    let empty: String
    let items: [Day]

    static func read() -> SunText? {
        guard let text = UserDefaults(suiteName: "group.app.clearspot")?.string(forKey: "cs.widget") else { return nil }
        return try? JSONDecoder().decode(SunText.self, from: Data(text.utf8))
    }
}

struct SunEntry: TimelineEntry {
    let date: Date
    let title: String
    let line: String

    static let turkey: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Europe/Istanbul") ?? .current
        return c
    }()

    /// The first day whose sun is not over yet at `date`.
    static func at(_ date: Date, _ text: SunText?) -> SunEntry {
        guard let text = text else { return SunEntry(date: date, title: "ClearSpot", line: "") }
        guard let day = text.items.first(where: { $0.end > date }) else { return SunEntry(date: date, title: "ClearSpot", line: text.empty) }
        let days = turkey.dateComponents([.day], from: turkey.startOfDay(for: date), to: turkey.startOfDay(for: day.end)).day ?? 0
        let name = days == 0 ? text.today : days == 1 ? text.tomorrow : ""
        return SunEntry(date: date, title: name.isEmpty ? day.span : "\(name) \(day.span)", line: day.line)
    }
}

struct SunProvider: TimelineProvider {
    func placeholder(in context: Context) -> SunEntry { SunEntry(date: Date(), title: "ClearSpot", line: "") }
    func getSnapshot(in context: Context, completion: @escaping (SunEntry) -> Void) { completion(.at(Date(), .read())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<SunEntry>) -> Void) {
        // it changes when a day's sun is over and at midnight, when "tomorrow" becomes "today"
        let now = Date(), text = SunText.read()
        let midnight = SunEntry.turkey.startOfDay(for: now.addingTimeInterval(86_400))
        let turns = ([midnight] + (text?.items ?? []).map { $0.end.addingTimeInterval(1) }).filter { $0 > now }
        completion(Timeline(entries: ([now] + turns.sorted()).map { .at($0, text) }, policy: .atEnd))
    }
}

struct SunWidgetView: View {
    let entry: SunEntry
    private let ink = Color(red: 0.043, green: 0.102, blue: 0.208)
    private let sky = LinearGradient(colors: [Color(red: 0.49, green: 0.72, blue: 0.98), Color(red: 0.95, green: 0.97, blue: 0.99)], startPoint: .top, endPoint: .bottom)

    var body: some View {
        let words = VStack(alignment: .leading, spacing: 4) {
            Circle().fill(Color(red: 1, green: 0.835, blue: 0.239)).overlay(Circle().stroke(ink, lineWidth: 2)).frame(width: 18, height: 18)
            Spacer(minLength: 0)
            Text(entry.title).font(.headline).minimumScaleFactor(0.7).lineLimit(2)
            if !entry.line.isEmpty { Text(entry.line).font(.caption).lineLimit(2) }
        }
        .foregroundColor(ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        if #available(iOS 17.0, *) {
            words.containerBackground(for: .widget) { sky }
        } else {
            words.padding().background(sky)
        }
    }
}

@main
struct SunWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SunWidget", provider: SunProvider()) { SunWidgetView(entry: $0) }
            .configurationDisplayName("ClearSpot")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}
