import MapKit
import SwiftUI

/// "Get directions": a menu of navigation apps (Apple Maps, Google Maps, Waze)
/// that opens the party's spot in the one picked. Google Maps and Waze use
/// their web addresses, which open the app when it's installed and the
/// website when it isn't, so no app list needs declaring.
struct DirectionsMenu<Label: View>: View {
    @Environment(AppModel.self) private var app
    @Environment(\.openURL) private var openURL
    let lat: Double
    let lng: Double
    let name: String?
    @ViewBuilder let label: () -> Label

    var body: some View {
        Menu {
            Button("Apple Maps") { open("apple") }
            Button("Google Maps") { open("google") }
            Button("Waze") { open("waze") }
        } label: {
            label()
        }
    }

    private func open(_ choice: String) {
        app.analytics.capture("directions_opened", ["app": choice])
        switch choice {
        case "apple":
            let item = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lng)))
            item.name = name
            item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeDefault])
        case "google":
            if let url = URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(lat),\(lng)") { openURL(url) }
        default:
            if let url = URL(string: "https://waze.com/ul?ll=\(lat),\(lng)&navigate=yes") { openURL(url) }
        }
    }
}
