import XCTest
@testable import PartyNearMe

final class AuthTests: XCTestCase {
    func testPkceChallengeIsBase64UrlSha256OfTheVerifier() {
        // Worked out separately with Python's hashlib and base64.urlsafe_b64encode, padding dropped.
        let pkce = PKCE(verifier: "dBjftJeZ4CVP-mJ92K9GJQBXcNmpypEEpqAn7XRVnYpUSEFg")
        XCTAssertEqual(pkce.challenge, "631VVsMrC9p6eUv3QurezgHPrzIBCMoEkEAyPXTnZxU")
    }

    func testRandomVerifiersAreLongEnoughAndDiffer() {
        let first = PKCE.randomVerifier()
        XCTAssertGreaterThanOrEqual(first.count, 43)
        XCTAssertNotEqual(first, PKCE.randomVerifier())
        XCTAssertNil(first.rangeOfCharacter(from: CharacterSet(charactersIn: "+/=")))
    }

    func testCallbackWithCodeGivesTheCode() throws {
        let url = URL(string: "partynearme://auth-callback?code=abc123")!
        XCTAssertEqual(try AuthClient.parseCallback(url).get(), "abc123")
    }

    func testCallbackErrorsComeFromQueryOrFragment() {
        let query = URL(string: "partynearme://auth-callback?error=access_denied&error_description=User+said+no")!
        let fragment = URL(string: "partynearme://auth-callback#error=server_error&error_description=Something%20broke")!
        XCTAssertEqual(message(AuthClient.parseCallback(query)), "User said no")
        XCTAssertEqual(message(AuthClient.parseCallback(fragment)), "Something broke")
        XCTAssertEqual(message(AuthClient.parseCallback(URL(string: "partynearme://auth-callback")!)), "Sign-in failed")
    }

    func testAuthMessagesAreFriendly() {
        XCTAssertEqual(AuthClient.authMessage(Data(#"{"error_description":"Invalid login credentials"}"#.utf8)),
                       "Wrong email or password")
        XCTAssertEqual(AuthClient.authMessage(Data(#"{"msg":"Email not confirmed"}"#.utf8)),
                       "Confirm your email first, using the link we sent you")
        XCTAssertEqual(AuthClient.authMessage(Data(#"{"message":"Password is too weak"}"#.utf8)), "Password is too weak")
        XCTAssertEqual(AuthClient.authMessage(Data("not json".utf8)), "Sign-in failed")
    }

    func testAuthorizeUrlCarriesTheChallenge() {
        let pkce = PKCE(verifier: "dBjftJeZ4CVP-mJ92K9GJQBXcNmpypEEpqAn7XRVnYpUSEFg")
        let url = AuthClient().authorizeURL(provider: "google", redirectTo: AppConfig.authCallback, pkce: pkce)
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        XCTAssertTrue(url.absoluteString.hasPrefix("https://meetbry.com/auth/start?"))
        XCTAssertEqual(items.first { $0.name == "provider" }?.value, "google")
        XCTAssertEqual(items.first { $0.name == "redirect_to" }?.value, "partynearme://auth-callback")
        XCTAssertEqual(items.first { $0.name == "code_challenge" }?.value, pkce.challenge)
        XCTAssertEqual(items.first { $0.name == "code_challenge_method" }?.value, "s256")
    }

    func testGoogleSignInAsksGoogleForATokenForMeetbry() {
        let request = GoogleSignIn(nonce: "abc", state: "app.0123456789abcdef")
        let url = request.authorizeURL(clientID: "web.apps.googleusercontent.com")
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        func value(_ name: String) -> String? { items.first { $0.name == name }?.value }
        XCTAssertEqual(url.host, "accounts.google.com")
        XCTAssertEqual(value("client_id"), "web.apps.googleusercontent.com")
        XCTAssertEqual(value("redirect_uri"), "https://meetbry.com/auth/google")
        XCTAssertEqual(value("response_type"), "id_token")
        XCTAssertEqual(value("response_mode"), "form_post")
        // Google gets the nonce's hash only; Supabase gets the raw one.
        XCTAssertEqual(value("nonce"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        XCTAssertEqual(value("state"), "app.0123456789abcdef")
    }

    func testGoogleSignInOnlyTakesTheAnswerToItsOwnRequest() {
        let request = GoogleSignIn(nonce: "abc", state: "app.0123456789abcdef")
        let good = URL(string: "partynearme://auth-callback#id_token=t0ken&state=app.0123456789abcdef")!
        XCTAssertEqual(try request.parseCallback(good).get(), "t0ken")
        let other = URL(string: "partynearme://auth-callback#id_token=t0ken&state=app.someone-else")!
        XCTAssertThrowsError(try request.parseCallback(other).get())
        let denied = URL(string: "partynearme://auth-callback#error=access_denied&state=app.0123456789abcdef")!
        XCTAssertThrowsError(try request.parseCallback(denied).get()) { XCTAssertEqual(($0 as? APIError)?.message, "access_denied") }
    }

    @MainActor
    func testFreshTokenIsUsedWithoutRefreshing() async throws {
        let session = Session(accessToken: "fresh", refreshToken: "r", expiresAt: Date().timeIntervalSince1970 + 3600,
                              userId: "u", email: nil)
        let store = MemorySessionStore(session)
        let manager = SessionManager(store: store)
        let token = try await manager.accessToken()
        XCTAssertEqual(token, "fresh")
    }

    @MainActor
    func testSignedOutHasNoToken() async {
        let manager = SessionManager(store: MemorySessionStore())
        do {
            _ = try await manager.accessToken()
            XCTFail("Expected SignedOutError")
        } catch {
            XCTAssertTrue(error is SignedOutError)
            XCTAssertEqual(error.userMessage, "Please sign in again")
        }
    }

    func testAppleNonceIsLowercaseHexSha256() {
        // SHA-256 of "abc" from FIPS 180-2.
        XCTAssertEqual(AppleNonce.sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }

    private func message(_ result: Result<String, APIError>) -> String? {
        if case .failure(let error) = result { return error.message }
        return nil
    }
}
