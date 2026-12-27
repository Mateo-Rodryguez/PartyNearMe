/** Public values only, the same ones the phone apps ship with: RLS protects the data. */
export const config = {
	apiBaseUrl: 'https://partynearme-api.onrender.com',
	supabaseUrl: 'https://vvkckzrhzgdrazhjitse.supabase.co',
	supabaseKey: 'sb_publishable_lU8CqYjRgUy5kr9Y8QbBNQ_NiPtoCil',
	/** PostHog's project key (public, write-only), the same project as the apps; null turns analytics off. */
	posthogKey: 'phc_B4hyjqciBxdUAianpS5sdiwKvHqwccTDQpu6wLTdGcyw' as string | null,
	posthogHost: 'https://eu.i.posthog.com',
	/**
	 * The Google OAuth web client's public ID, the same one Supabase uses, for our own
	 * Google sign-in that names meetbry.com rather than the supabase.co address
	 * (api/auth.ts). Null goes through Supabase's page instead.
	 */
	googleClientId: '930264999975-u3o92d2kdmuvqbi5mp43ks25n38n08d8.apps.googleusercontent.com' as string | null,
	/**
	 * Shows "Continue with Apple" once Apple sign-in for the web is set up in
	 * Supabase (a Services ID and key; see docs/web.md). The iPhone's native
	 * Apple sign-in doesn't need those, so the provider being on isn't enough.
	 */
	appleOnWeb: false,
	/**
	 * Shows "Email me a code" (sign in with a 6-digit code, no password) once
	 * Supabase sends email through our own free sender and its Magic Link
	 * template includes the code (docs/security.md). Supabase's built-in
	 * sender only reaches the project's own team, so this waits for that setup.
	 */
	emailCodes: false,
	/** The commit this build came from (set by vite.config.ts), sent with feedback so a bad release shows up. */
	version: __APP_VERSION__,
	/** The password reset email leads to this page on the API. */
	get resetPasswordPage() {
		return `${this.apiBaseUrl}/reset-password`;
	}
} as const;
