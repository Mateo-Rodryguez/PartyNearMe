package com.partynearme.core.auth

import com.partynearme.core.SignedOutException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * Owns the current session: hands out a fresh access token, refreshing it
 * shortly before it expires, with one refresh at a time.
 */
class SessionManager(
    private val auth: AuthClient,
    private val store: SessionStore,
    private val now: () -> Long,
    /** Google's OAuth client for our own Google sign-in ([GoogleSignIn]); null goes through Supabase's page. */
    private val googleClientId: String? = null,
) {
    private val _session = MutableStateFlow(store.load())
    val session: StateFlow<Session?> = _session.asStateFlow()
    private val refreshLock = Mutex()

    suspend fun signIn(email: String, password: String) = set(auth.signIn(email, password))

    /** Returns false when the user has to confirm their email before signing in. */
    suspend fun signUp(email: String, password: String): Boolean =
        when (val result = auth.signUp(email, password)) {
            is AuthClient.SignUpResult.SignedIn -> { set(result.session); true }
            AuthClient.SignUpResult.CheckEmail -> false
        }

    /**
     * Signs in with Google (or another provider) in the browser. [openBrowser] shows
     * the page and returns the address it came back to, or null if the user closed it.
     * Returns false when they gave up.
     */
    suspend fun signInWith(provider: String, redirectTo: String, openBrowser: suspend (String) -> String?): Boolean {
        val google = googleClientId
        if (provider == "google" && google != null) {
            val request = GoogleSignIn()
            val back = openBrowser(auth.googleAuthorizeUrl(google, request)) ?: return false
            val token = AuthClient.parseGoogleCallback(back, request.state).getOrThrow()
            set(auth.signInWithIdToken("google", token, request.nonce))
            return true
        }
        val pkce = Pkce()
        val back = openBrowser(auth.authorizeUrl(provider, redirectTo, pkce)) ?: return false
        val code = AuthClient.parseCallback(back).getOrThrow()
        set(auth.exchangeCode(code, pkce))
        return true
    }

    suspend fun signOut() {
        val current = _session.value ?: return
        set(null)
        auth.signOut(current.accessToken)
    }

    /** Drops the local session without telling the server, e.g. after the account was deleted. */
    fun forget() = set(null)

    /** A token that is valid for at least another minute. */
    suspend fun accessToken(): String {
        val current = _session.value ?: throw SignedOutException()
        if (current.expiresAt - now() > MARGIN_SECONDS) return current.accessToken
        return refresh(current.accessToken)
    }

    /**
     * Gets a new access token. [stale] is the token that just failed, so a
     * caller that lost the race to another refresh reuses its result.
     */
    suspend fun refresh(stale: String): String = refreshLock.withLock {
        val current = _session.value ?: throw SignedOutException()
        if (current.accessToken != stale && current.expiresAt - now() > MARGIN_SECONDS) {
            return current.accessToken
        }
        val renewed = auth.refresh(current.refreshToken)
        if (renewed == null) {
            set(null)
            throw SignedOutException()
        }
        set(renewed)
        renewed.accessToken
    }

    private fun set(session: Session?) {
        store.save(session)
        _session.value = session
    }

    private companion object {
        const val MARGIN_SECONDS = 60
    }
}
