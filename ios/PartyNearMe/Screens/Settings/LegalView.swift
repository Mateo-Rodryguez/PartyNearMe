import SwiftUI
import WebKit

/// The legal pages the server hosts, so they can change without an app update.
enum LegalPage: String, Hashable, Identifiable {
    case privacy, terms

    var id: String { rawValue }
    var title: String { self == .privacy ? t("Privacy policy") : t("Terms") }
}

/// The privacy policy or terms, read without leaving the app: the server's page
/// (without its own title, in the app's light or dark) under the app's navigation bar.
struct LegalView: View {
    let page: LegalPage
    @Environment(\.colorScheme) private var scheme
    @State private var state = LegalWebView.LoadState.loading
    @State private var attemptNo = 0

    private var url: URL {
        URL(string: "\(AppConfig.apiBase)/\(page.rawValue)?embed=1&theme=\(scheme == .dark ? "dark" : "light")")!
    }

    var body: some View {
        ZStack {
            LegalWebView(url: url) { state = $0 }
                .id("\(attemptNo)-\(url)")
            switch state {
            case .loading:
                ProgressView()
            case .failed:
                ListMessage(text: t("Couldn't load this page. Check your connection.")) {
                    state = .loading
                    attemptNo += 1
                }
                .padding(24)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(AppBackground())
            case .loaded:
                EmptyView()
            }
        }
        .background(AppBackground())
        .navigationTitle(page.title)
        .navigationBarTitleDisplayMode(.inline)
        .analyticsScreen(page.rawValue)
    }
}

/// A WKWebView for our own pages. Links within the page (its contents list) stay in
/// it; anything else, such as the contact email, opens in the app that handles it.
struct LegalWebView: UIViewRepresentable {
    enum LoadState { case loading, loaded, failed }

    let url: URL
    let onState: (LoadState) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(host: url.host, onState: onState) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // The pages are plain HTML; nothing on them needs scripts or to be kept.
        config.defaultWebpagePreferences.allowsContentJavaScript = false
        config.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        view.navigationDelegate = context.coordinator
        view.load(URLRequest(url: url))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    @MainActor final class Coordinator: NSObject, WKNavigationDelegate {
        let host: String?
        let onState: (LoadState) -> Void

        init(host: String?, onState: @escaping (LoadState) -> Void) {
            self.host = host
            self.onState = onState
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
            guard let target = action.request.url else { return decisionHandler(.cancel) }
            if target.scheme == "https", target.host == host { return decisionHandler(.allow) }
            UIApplication.shared.open(target)
            decisionHandler(.cancel)
        }

        func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                     decisionHandler: @escaping @MainActor @Sendable (WKNavigationResponsePolicy) -> Void) {
            if let http = response.response as? HTTPURLResponse, response.isForMainFrame, !(200..<300).contains(http.statusCode) {
                onState(.failed)
                return decisionHandler(.cancel)
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { onState(.loaded) }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { onState(.failed) }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            onState(.failed)
        }
    }
}
