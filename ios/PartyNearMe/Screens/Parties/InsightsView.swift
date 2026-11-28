import SwiftUI

/// How a party did, for its host (docs/host-insights.md). Counts only, never who did what.
struct InsightsView: View {
    @Environment(AppModel.self) private var app
    let eventId: String

    @State private var insights: Insights?
    @State private var party: Event?
    @State private var error: String?

    var body: some View {
        ScrollView {
            if let insights, let party {
                content(insights, party)
            } else if let error {
                ListMessage(text: error) { Task { await load() } }
                    .padding(.top, 40)
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(40)
            }
        }
        .background(AppBackground())
        .refreshable { await load() }
        .navigationTitle(t("Insights"))
        .navigationBarTitleDisplayMode(.inline)
        .task { if insights == nil { await load() } }
    }

    private func load() async {
        error = nil
        do {
            async let data = app.api.insights(eventId)
            async let event = app.api.event(eventId)
            let (fresh, loaded) = try await (data, event)
            insights = fresh
            party = loaded
        } catch is CancellationError {
        } catch {
            if insights == nil { self.error = error.userMessage } else { app.show(error.userMessage) }
        }
    }

    @ViewBuilder private func content(_ data: Insights, _ party: Event) -> some View {
        let s = data.summary
        let avg = data.pro?.previous
        let notYet = t("Once the party starts")
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text(Formatting.dayLabel(party.startsAt).uppercased() + " · " + Formatting.clockTime(party.startsAt))
                    .font(.overline).tracking(1).foregroundStyle(Color.appSecondaryText)
                Text(party.title).font(.title2.weight(.bold)).foregroundStyle(Color.appText)
            }

            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                tile(tc("count", "Going"), "\(s.going)", avg.flatMap { InsightsText.versusAverage(s.going, $0.avgGoing) })
                tile(t("Checked in"), "\(s.checkedIn)",
                     data.started ? avg.flatMap { InsightsText.versusAverage(s.checkedIn, $0.avgCheckedIn) } : notYet)
                tile(t("Showed up"), s.showUpRate.map(InsightsText.percent) ?? "–",
                     s.showUpRate != nil ? t("of people going") : (data.started ? t("Nobody going yet") : notYet))
                tile(t("Opened by"), "\(s.openedBy)", avg.flatMap { InsightsText.versusAverage(s.openedBy, $0.avgOpenedBy) })
            }

            card(t("Reach")) {
                fact("Saw it in a list", s.seenBy)
                fact(tc("count", "Interested"), s.interested)
                if party.isPrivate { fact("Waiting for approval", s.requested) }
                fact("Saved it", s.saves)
                fact("Shared from the app", s.shares)
                fact("Share link opens", s.linkOpens)
                fact("Chat invites sent", s.invitesSent)
            }

            if !data.started && s.checkedIn == 0 {
                NavigationLink(value: Route.guests(eventId: party.id, title: party.title)) {
                    Text(t("Tick guests off on the guest list as they arrive, or they can tap “I'm here” at the party. That's how show-ups and arrival times are counted."))
                        .font(.footnote)
                        .foregroundStyle(Color.appSecondaryText)
                        .multilineTextAlignment(.leading)
                }
                .buttonStyle(.plain)
            }

            if let pro = data.pro {
                card(t("How guests found it")) {
                    if pro.sources.isEmpty {
                        muted(t("Once people say they're going, you'll see where they came across your party."))
                    } else {
                        bars(pro.sources.map { (InsightsText.source($0.source), $0.guests) })
                    }
                    if s.going > 0 {
                        Text(pro.repeatGuests > 0
                             ? t("{repeat} of {going} going came to one of your earlier parties.", ["repeat": pro.repeatGuests, "going": s.going])
                             : t("Everyone going is new to your parties."))
                            .font(.subheadline)
                            .foregroundStyle(Color.appText)
                    }
                }
                card(t("When people said yes")) {
                    if s.going == 0 {
                        muted(t("No one's going yet."))
                    } else {
                        bars(pro.rsvpTiming.map { (InsightsText.timing($0.bucket), $0.going) })
                    }
                }
                card(t("Arrivals")) {
                    if pro.arrivals.isEmpty {
                        muted(t("No check-ins yet."))
                    } else {
                        if let peak = pro.peakArrival, let start = Formatting.date(peak) {
                            let end = start.addingTimeInterval(30 * 60).formatted(.iso8601)
                            Text(t("Busiest from {from} to {to}", ["from": Formatting.clockTime(peak), "to": Formatting.clockTime(end)]))
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Color.appText)
                        }
                        bars(pro.arrivals.map { (Formatting.clockTime($0.at), $0.count) })
                    }
                }
                if !pro.previous.events.isEmpty {
                    card(t("Your last parties")) {
                        compareRow(t("Party"), tc("count", "Going"), tc("count", "Here"), t("Opened"), header: true)
                        compareRow(t("This one"), "\(s.going)", "\(s.checkedIn)", "\(s.openedBy)", bold: true)
                        ForEach(pro.previous.events) { prev in
                            NavigationLink(value: Route.insights(eventId: prev.id)) {
                                compareRow("\(prev.title) · \(Formatting.dayLabel(prev.startsAt))", "\(prev.going)",
                                           "\(prev.checkedIn)", "\(prev.openedBy)", link: true)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }

            muted(t("Counts only: insights never show who did what."))
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
    }

    private func tile(_ label: String, _ value: String, _ note: String?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value).font(.system(size: 30, weight: .heavy)).monospacedDigit().foregroundStyle(Color.appText)
            Text(label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
            if let note { Text(note).font(.caption).foregroundStyle(Color.appSecondaryText) }
        }
        .frame(maxWidth: .infinity, minHeight: 104, alignment: .topLeading)
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.appField))
    }

    private func card<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.headline).foregroundStyle(Color.appText)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.appField))
    }

    private func fact(_ label: String, _ value: Int) -> some View {
        HStack {
            Text(label).foregroundStyle(Color.appSecondaryText)
            Spacer()
            Text("\(value)").fontWeight(.bold).monospacedDigit().foregroundStyle(Color.appText)
        }
        .font(.subheadline)
    }

    private func muted(_ text: String) -> some View {
        Text(text).font(.subheadline).foregroundStyle(Color.appSecondaryText)
    }

    /// One series of horizontal bars with the value at the end; the longest bar is the biggest value.
    private func bars(_ rows: [(String, Int)]) -> some View {
        let most = max(1, rows.map(\.1).max() ?? 1)
        return VStack(spacing: 8) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 10) {
                    Text(row.0).font(.subheadline).foregroundStyle(Color.appText).lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    GeometryReader { geo in
                        if row.1 > 0 {
                            UnevenRoundedRectangle(bottomTrailingRadius: 4, topTrailingRadius: 4)
                                .fill(Color.appAccent)
                                .frame(width: max(4, geo.size.width * CGFloat(row.1) / CGFloat(most)))
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .frame(height: 10)
                    Text("\(row.1)").font(.subheadline.weight(.bold)).monospacedDigit().foregroundStyle(Color.appText)
                        .frame(width: 32, alignment: .trailing)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(row.0): \(row.1)")
            }
        }
    }

    private func compareRow(_ name: String, _ going: String, _ here: String, _ opened: String,
                            header: Bool = false, bold: Bool = false, link: Bool = false) -> some View {
        HStack(spacing: 0) {
            Text(name).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(link ? Color.appAccent : (header ? Color.appSecondaryText : Color.appText))
            ForEach(Array([going, here, opened].enumerated()), id: \.offset) { _, value in
                Text(value).monospacedDigit().frame(width: 56, alignment: .trailing)
                    .foregroundStyle(header ? Color.appSecondaryText : Color.appText)
            }
        }
        .font(.subheadline.weight(header || bold ? .bold : .regular))
        .padding(.vertical, 2)
    }
}
