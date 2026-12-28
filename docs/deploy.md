# Deploying the backend

The API and the photo worker run on Render, set up from `render.yaml`. The
database is deployed separately, by the Deploy database workflow on every merge
that changes `supabase/migrations`.

## First-time setup

1. **Public photo address.** In Cloudflare: R2 > `partynearme-media` > Settings >
   Public access > R2.dev subdomain > Allow. Copy the `https://pub-….r2.dev`
   address. This is `MEDIA_BASE_URL`.
2. **Database connection string.** In Supabase: Connect (top bar) > Connection
   string > Transaction pooler (port 6543). Put your database password in place
   of `[YOUR-PASSWORD]`. This is `DATABASE_URL`.
3. **OpenAI key.** platform.openai.com > API keys > Create new secret key. The
   moderation endpoint is free, but the account still needs to exist.
4. **Render.** Sign in with GitHub at dashboard.render.com, then New > Blueprint,
   pick the PartyNearMe repo and the `PartyApp` branch. Render reads
   `render.yaml` and asks for the secret values: `DATABASE_URL`,
   `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `OPENAI_API_KEY`,
   `MEDIA_BASE_URL`. Paste them there, never into chat or the repo.
5. Check `https://partynearme-api.onrender.com/health` returns `{"status":"ok"}`.

After that, every merge into `PartyApp` that touches `backend/` redeploys.

## Push notifications (optional)

Push stays off until `FIREBASE_SERVICE_ACCOUNT` is set; messages and RSVPs
still work without it.

1. Create a project at console.firebase.google.com (Analytics can stay off).
2. Add an Android app with the package name `com.partynearme.app` and download
   its `google-services.json`. It holds public IDs only; it goes in
   `app/androidApp/` so the app can get a push token (see docs/app.md).
3. Project settings > Service accounts > Generate new private key. This
   downloads a JSON file.
4. In Render, add `FIREBASE_SERVICE_ACCOUNT` and paste the whole file contents
   as the value. It is a secret: never commit it or paste it into chat.
5. For iPhones, later: Project settings > Cloud Messaging > upload the APNs key
   from the Apple developer account.

## Privacy policy and terms

The server publishes them at `/privacy` and `/terms` (for example
https://partynearme-api.onrender.com/privacy); the store listings link there.
Set `CONTACT_EMAIL` in Render to the address people should write to; until then
the pages point to the store listing instead. Moderation is in docs/moderation.md.

## Password resets and Google sign-in

Both are set up in the Supabase dashboard, under Authentication:

1. **URL Configuration > Redirect URLs:** add
   `https://partynearme-api.onrender.com/reset-password` (where the reset email
   leads) and `partynearme://auth-callback` (where Google sign-in returns to the app).
2. **Password resets** then work: "Forgot password?" on the sign-in screen emails a
   link to a page on our server (`/reset-password`), which sets the new password with
   Supabase directly. It needs `SUPABASE_PUBLISHABLE_KEY`, which `render.yaml` sets.
3. **Google:** in Google Cloud console (free), create an OAuth client of type *Web
   application*. Paste its client ID and secret under **Sign In / Providers > Google**
   in Supabase and turn it on. The app shows "Continue with Google" as soon as the
   provider is on.
   - Authorised redirect URI `https://meetbry.com/auth/google`: the apps and the
     website ask Google for an ID token themselves and Google posts it there
     (`web/functions/auth/google.js`), so Google's chooser says "continue to
     meetbry.com" (or "Meetbry" once the brand is verified) rather than our
     supabase.co address. The client ID is public and sits in each app's config
     (`googleClientId`); set it to null to fall back to Supabase's own page.
   - Authorised redirect URI `https://vvkckzrhzgdrazhjitse.supabase.co/auth/v1/callback`:
     only for that fallback and for app versions before 1.0.1. Remove it (and
     `supabase.co` from **Branding > Authorised domains**) once those are gone,
     because Google's brand verification needs every authorised domain to be ours.
   - **Branding:** app name Meetbry, logo, home page `https://meetbry.com`, privacy
     `https://meetbry.com/privacy`, terms `https://meetbry.com/terms`, authorised
     domain `meetbry.com` (verified in Google Search Console with a DNS record), then
     **Verify branding**. Free; it lets Google show the name and logo.
4. **Apple** works the same way once the Apple developer account exists, and Apple
   requires it next to Google before the App Store review.

## Usage statistics (PostHog)

The app counts which screens and features get used, where people get stuck
(errors, empty Nearby, failed sign-ins) and how long they stay, sent straight
from the phone to PostHog's EU cloud. The full list of events and the
dashboards to build are in [analytics.md](analytics.md). The project
(PartyNearMe, EU cloud, free plan, set up 2026-11-08) and its key are already
in the app. To set it up again from scratch:

1. Sign up at eu.posthog.com (free tier, EU region) and create a project.
2. Project settings: turn on **Discard client IP data**, so no addresses are kept.
3. Copy the **Project API key** (starts with `phc_`; it is public and write-only)
   into `posthogKey` in `app/androidApp/.../PartyApp.kt` and
   `ios/PartyNearMe/Core/AppConfig.swift`.

Events carry the account id, the platform and plain counts only, and no person
profiles are made. Feedback, the recommend score and "how did you hear about
us?" work without PostHog: they go to the `feedback` table in Supabase (SQL in
analytics.md). People can turn it off under Settings > Share usage stats, which
appears once a key is set. The privacy policy already describes it.

## Error reports (Sentry)

Unexpected server errors (anything that returns a 500) and worker failures go to
the Sentry project `partynearme-api` (organisation PartyNearMe, EU region). The DSN is
in `render.yaml`; it is public, so it is fine in git. Only errors are sent: no tracing,
and no request headers, bodies, query strings or database data, just the route
pattern (like `/posts/:id`) and the user's id. Without `SENTRY_DSN` nothing is sent.

## Rate limits

- **Per address:** every request counts towards `RATE_LIMIT_PER_MINUTE` (120 by default)
  per IP address.
- **Per person:** uploading, posting, creating parties, sending messages and reporting
  have their own limits in `backend/src/limits.ts`, counted from the person's recent
  rows in the database, so they survive restarts and need no Redis. Going over gives
  a 429 with a message the app shows as is.
- **Sign-in and sign-up** go straight to Supabase Auth, which applies its own limits;
  they can be tuned in the Supabase dashboard's Authentication settings.

## Notes

- The free plan sleeps after 15 minutes without traffic and takes about a minute
  to wake. Fine for testing; switch the plan to Starter before the public beta.
- `RUN_WORKER=true` runs the photo worker inside the API process. When traffic
  grows, set it to `false` and add a Render background worker running
  `npm run worker` with the same environment.
- The r2.dev address makes the whole bucket readable. Phone uploads sit under
  random, unlisted names and are deleted once processed, so this is acceptable
  for testing. Before launch, move to a custom domain and allow only `media/`.
