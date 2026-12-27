import CryptoKit
import Foundation

/// Sign in with Google straight from Google, not through Supabase's own redirect.
///
/// Google's account chooser says "to continue to <the address it answers to>" until the
/// brand is verified, and Supabase's is our project's random supabase.co address, which
/// looks like a scam. So we ask Google directly for an ID token, which it posts to
/// meetbry.com/auth/google (web/functions/auth/google.js); that page passes it back to
/// the app, and Supabase swaps it for a session. Free; the other fix, a custom Supabase
/// domain, is a paid add-on. The same flow runs on Android and the website.
///
/// `nonce` stays in the app; Google only sees its SHA-256, and Supabase checks the token
/// carries that hash, so a token caught on the way back is useless without it. `state`
/// ties the answer to this sign-in.
struct GoogleSignIn {
    let nonce: String
    let state: String

    init(nonce: String = PKCE.randomVerifier(), state: String = "app." + PKCE.randomVerifier()) {
        self.nonce = nonce
        self.state = state
    }

    /// Lowercase hex SHA-256, the form Supabase checks against the token.
    var hashedNonce: String { SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined() }

    /// Where Google sends its answer: it must be listed on the Google OAuth client.
    static let returnPage = "https://meetbry.com/auth/google"

    /// Google's sign-in page, asking for an ID token for this sign-in.
    func authorizeURL(clientID: String) -> URL {
        var components = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        components.queryItems = [
            URLQueryItem(name: "client_id", value: clientID),
            URLQueryItem(name: "redirect_uri", value: Self.returnPage),
            URLQueryItem(name: "response_type", value: "id_token"),
            // Google posts the token to our page rather than putting it in the address.
            URLQueryItem(name: "response_mode", value: "form_post"),
            URLQueryItem(name: "scope", value: "openid email profile"),
            URLQueryItem(name: "nonce", value: hashedNonce),
            URLQueryItem(name: "state", value: state),
        ]
        return components.url!
    }

    /// Reads where Google sign-in came back to: the ID token, if it answers this sign-in.
    func parseCallback(_ url: URL) -> Result<String, APIError> {
        let failed = APIError(status: 400, message: t("Sign-in failed"))
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return .failure(failed) }
        var fragment = URLComponents()
        fragment.percentEncodedQuery = components.percentEncodedFragment
        let items = fragment.queryItems ?? []
        func value(_ name: String) -> String? { items.first { $0.name == name }?.value }
        if let token = value("id_token"), value("state") == state { return .success(token) }
        let error = value("error_description") ?? value("error")
        return .failure(APIError(status: 400, message: error?.replacingOccurrences(of: "+", with: " ") ?? failed.message))
    }
}
