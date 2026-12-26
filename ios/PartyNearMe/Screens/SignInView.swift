import AuthenticationServices
import CryptoKit
import SwiftUI

/// Sign in, create an account, or ask for a password reset link: one screen, three modes.
struct SignInView: View {
    enum Mode { case signIn, create, reset }

    @Environment(AppModel.self) private var app
    @Environment(\.webAuthenticationSession) private var webAuthenticationSession
    @Environment(\.colorScheme) private var colorScheme

    @State private var mode: Mode
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    /// What is signing in right now. Only that button shows a spinner; the others just wait.
    @State private var busy: Busy?
    /// The privacy policy or terms, open in a sheet over sign-in (which keeps what was typed).
    @State private var legalPage: LegalPage?
    @State private var error: String?
    /// "Check your inbox": after signing up with email confirmation on, or asking for a reset link.
    @State private var sentTo: (email: String, reset: Bool)?
    /// Google sign-in, on in Supabase. Drawn from the first frame (last answer, or on by
    /// default) so the button never pops in, then corrected by the server's answer.
    @AppStorage("signIn.google") private var google = true
    /// Sign in with Apple, likewise remembered from the last time the provider list was read.
    @AppStorage("signIn.apple") private var apple = false
    /// The raw nonce of the Apple sign-in in progress; Apple gets its SHA-256.
    @State private var appleNonce = ""
    @FocusState private var focus: Field?

    private enum Field { case email, password }
    private enum Busy { case email, apple, google }

    init(mode: Mode = .signIn) {
        _mode = State(initialValue: mode)
    }

    private var ready: Bool {
        busy == nil && email.contains("@") && (mode == .reset || password.count >= (mode == .create ? 8 : 1))
    }

    var body: some View {
        ZStack {
            AppBackground()
            Glow()
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Spacer(minLength: 56)
                    Wordmark(size: 40)
                    if let sentTo {
                        inbox(sentTo)
                    } else {
                        form
                    }
                }
                .padding(.horizontal, 24)
                .padding(.bottom, 24)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .animation(.snappy, value: mode)
        .animation(.snappy, value: error)
        .sheet(item: $legalPage) { page in
            NavigationStack {
                LegalView(page: page)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button(t("Done")) { legalPage = nil }
                        }
                    }
            }
        }
        .task {
            let providers = await app.providers()
            // Empty means offline: keep what's on screen rather than hiding the buttons.
            guard !providers.isEmpty else { return }
            google = providers.contains("google")
            apple = providers.contains("apple")
        }
    }

    @ViewBuilder private var form: some View {
        Text(heading)
            .headingStyle()
            .padding(.top, 8)
        Text(subheading)
            .secondaryStyle()
            .padding(.bottom, 12)

        PartyField(t("Email"), text: $email, prompt: "you@example.com")
            .textContentType(.emailAddress)
            .keyboardType(.emailAddress)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .submitLabel(mode == .reset ? .go : .next)
            .focused($focus, equals: .email)
            .onSubmit { if mode == .reset { submit() } else { focus = .password } }

        if mode != .reset {
            PartyField(label: t("Password"), text: $password, secure: !showPassword,
                       footnote: mode == .create ? t("At least 8 characters") : nil) {
                Button(showPassword ? t("Hide") : t("Show")) { showPassword.toggle() }
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.appAccent)
            }
            .textContentType(mode == .create ? .newPassword : .password)
            .submitLabel(.go)
            .focused($focus, equals: .password)
            .onSubmit(submit)
        }

        if mode == .signIn {
            Button(t("Forgot password?")) { switchTo(.reset) }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color.appAccent)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }

        ErrorText(message: error)

        PrimaryButton(primaryTitle, busy: busy == .email, action: submit)
            .disabled(!ready && busy != .email)
            .padding(.top, 4)

        if apple && mode != .reset {
            SignInWithAppleButton(.continue, onRequest: { request in
                appleNonce = PKCE.randomVerifier()
                request.requestedScopes = [.email]
                request.nonce = AppleNonce.sha256(appleNonce)
            }, onCompletion: finishAppleSignIn)
            .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
            .frame(height: 48)
            .clipShape(Capsule())
            .disabled(busy != nil)
        }

        if google && mode != .reset {
            SecondaryButton(t("Continue with Google"), systemImage: "globe", busy: busy == .google, action: signInWithGoogle)
                .disabled(busy != nil)
        }

        HStack(spacing: 4) {
            if mode == .reset {
                Button(t("Back to sign in")) { switchTo(.signIn) }.fontWeight(.bold)
            } else {
                Text(mode == .create ? t("Already have an account?") : t("New here?")).foregroundStyle(Color.appSecondaryText)
                Button(mode == .create ? t("Sign in") : t("Create an account")) { switchTo(mode == .create ? .signIn : .create) }
                    .fontWeight(.bold)
            }
        }
        .font(.subheadline)
        .foregroundStyle(Color.appAccent)
        .frame(maxWidth: .infinity)
        .padding(.top, 4)

        legal.padding(.top, 24)
    }

    private func inbox(_ sent: (email: String, reset: Bool)) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(t("Check your inbox")).headingStyle(.headline2).padding(.top, 8)
            Text(sent.reset
                 ? t("If {email} has an account, we sent it a link to choose a new password. Open it on this phone, then come back and sign in.", ["email": sent.email])
                 : t("We sent a link to {email}. Tap it, then come back and sign in.", ["email": sent.email]))
                .secondaryStyle()
            PrimaryButton(t("Back to sign in")) {
                sentTo = nil
                password = ""
                switchTo(.signIn)
            }
        }
    }

    private var legal: some View {
        VStack(spacing: 8) {
            Text(t("Meetbry is for people aged 18 and over. By continuing you agree to our Terms and Privacy policy."))
                .font(.footnote)
                .foregroundStyle(Color.appSecondaryText)
                .multilineTextAlignment(.center)
            HStack(spacing: 20) {
                Button(t("Terms")) { legalPage = .terms }
                Button(t("Privacy policy")) { legalPage = .privacy }
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Color.appAccent)
        }
        .frame(maxWidth: .infinity)
    }

    private var heading: String {
        switch mode {
        case .reset: t("Forgot your password?")
        case .create: t("Join the party.")
        case .signIn: "Find the party.\nShare the night."
        }
    }

    private var subheading: String {
        switch mode {
        case .reset: t("Enter your email and we'll send you a link to choose a new one.")
        case .create: t("Create your account to see what's on near you.")
        case .signIn: t("Sign in to see what's on near you tonight.")
        }
    }

    private var primaryTitle: String {
        switch mode {
        case .reset: t("Send reset link")
        case .create: t("Create account")
        case .signIn: t("Sign in")
        }
    }

    private func switchTo(_ next: Mode) {
        mode = next
        error = nil
    }

    private func submit() {
        guard ready else { return }
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        busy = .email
        error = nil
        focus = nil
        let action = switch mode {
        case .reset: "reset_password"
        case .create: "sign_up"
        case .signIn: "sign_in"
        }
        Task {
            do {
                var checkEmail = false
                switch mode {
                case .reset:
                    try await app.sendPasswordReset(email: address)
                    sentTo = (address, true)
                case .create:
                    let signedIn = try await app.sessions.signUp(email: address, password: password)
                    if !signedIn {
                        sentTo = (address, false)
                        checkEmail = true
                    }
                case .signIn:
                    try await app.sessions.signIn(email: address, password: password)
                }
                app.analytics.capture("auth_succeeded", ["method": "email", "action": action, "check_email": checkEmail])
            } catch {
                self.error = error.userMessage
                // The message is ours or Supabase's ("Invalid login credentials"), never what was typed.
                app.analytics.capture("auth_failed", ["method": "email", "action": action,
                                                      "reason": String(error.userMessage.prefix(80))])
            }
            busy = nil
        }
    }

    private func finishAppleSignIn(_ result: Result<ASAuthorization, Error>) {
        switch result {
        case .failure(let failure):
            if (failure as? ASAuthorizationError)?.code == .canceled {
                app.analytics.capture("auth_cancelled", ["method": "apple"])
            } else {
                error = t("Sign in with Apple didn't work. Try again.")
                app.analytics.capture("auth_failed", ["method": "apple", "reason": String(failure.localizedDescription.prefix(80))])
            }
        case .success(let authorization):
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = credential.identityToken,
                  let idToken = String(data: tokenData, encoding: .utf8) else {
                error = t("Sign in with Apple didn't work. Try again.")
                app.analytics.capture("auth_failed", ["method": "apple", "reason": "no identity token"])
                return
            }
            let nonce = appleNonce
            busy = .apple
            error = nil
            Task {
                do {
                    try await app.sessions.signInWithApple(idToken: idToken, nonce: nonce)
                    app.analytics.capture("auth_succeeded", ["method": "apple"])
                } catch {
                    self.error = error.userMessage
                    app.analytics.capture("auth_failed", ["method": "apple", "reason": String(error.userMessage.prefix(80))])
                }
                busy = nil
            }
        }
    }

    private func signInWithGoogle() {
        busy = .google
        error = nil
        Task {
            do {
                let done = try await app.sessions.signIn(with: "google") { url in
                    do {
                        return try await webAuthenticationSession.authenticate(using: url, callbackURLScheme: AppConfig.appScheme)
                    } catch ASWebAuthenticationSessionError.canceledLogin {
                        return nil
                    }
                }
                app.analytics.capture(done ? "auth_succeeded" : "auth_cancelled", ["method": "google"])
            } catch {
                self.error = error.userMessage
                app.analytics.capture("auth_failed", ["method": "google", "reason": String(error.userMessage.prefix(80))])
            }
            busy = nil
        }
    }
}

enum AppleNonce {
    /// Lowercase hex SHA-256, the form Apple puts back in the token and Supabase checks.
    static func sha256(_ raw: String) -> String {
        SHA256.hash(data: Data(raw.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}

/// Soft coloured light behind the sign-in screen, like stage lights at night or a sunset by day.
private struct Glow: View {
    var body: some View {
        GeometryReader { proxy in
            ZStack {
                RadialGradient(colors: [Brand.glow.0, .clear], center: .center, startRadius: 0, endRadius: 190)
                    .frame(width: 380, height: 380)
                    .position(x: 70, y: 110)
                RadialGradient(colors: [Brand.glow.1, .clear], center: .center, startRadius: 0, endRadius: 180)
                    .frame(width: 360, height: 360)
                    .position(x: proxy.size.width + 40, y: 240)
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
    }
}
