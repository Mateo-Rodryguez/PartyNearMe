# Web app

`web/` is PartyNearMe for the browser: its own code (React 19, Vite and TypeScript, with
React Router), not
the Android app run on the web, so it loads fast and feels like a website. It
talks to the same API and Supabase project as the phone apps.

## What's shared, and what isn't

Each platform has its own screens, built the way that platform does best.
A new feature means a small change in each, because these are shared:

| Shared | Where | Kept in step by |
|---|---|---|
| The API (routes and JSON) | `backend/` | The API's zod schemas; `web/src/lib/api/types.ts` mirrors them like `Models.kt` and the Swift models |
| Brand colours, gradients, party cover colours, corner radii | `design/tokens.json` | CI: `design/check.mjs` fails if `Theme.kt` or `Theme.swift` drift; the web generates its CSS from the file |
| Sign-in | Supabase Auth | Same flows: email and password, and Google with PKCE |

## How it's built

- **Plain files on Cloudflare Pages (free).** No server: the landing page is
  built ahead as HTML for search engines (`src/prerender.tsx`); every app
  page boots from `200.html` (see `public/_redirects`) and draws in the browser.
- **Small:** about 125 KB of JavaScript (gzipped) for the whole app; the map
  library loads only when the map picker opens.
- **Photos** use the server's sizes (`srcset`), lazy loading and the blurred
  BlurHash preview, like the apps.
- **The last feed shows at once** while the free server wakes up.
- **Ranking:** impressions, dwell time and opens go to `/interactions` like the apps.
- **Learning what people think:** new accounts go through the same setup as
  the apps (username, interests, how they heard about us, location), and
  feedback, the recommend card and the leaving reason go to `/feedback` with
  platform `web` (see [analytics.md](analytics.md)).
- **Security:** a Content Security Policy that only allows our API and
  Supabase; the session is a bearer token, never a cookie.

## Running it

```sh
cd web
npm install
npm run dev        # http://localhost:5173 (already allowed by the API's CORS)
npm run check      # types
node scripts/check-redirects.mjs   # every page opens when visited directly
npm test           # unit tests
npm run build && node scripts/smoke.mjs   # every page in Chromium with a fake API
```

## Putting it online (one-time, Mateo)

1. **Cloudflare Pages:** Cloudflare dashboard > Workers & Pages > Create >
   Pages > Connect to Git > pick `PartyNearMe`.
   - Project name: `partynearme` (gives https://partynearme.pages.dev)
   - Production branch: `PartyApp`
   - Framework preset: None
   - Root directory: `web`
   - Build command: `npm run build`
   - Build output directory: `build`
   - Environment variable: `NODE_VERSION` = `22`
   - Settings > Builds > Build watch paths: include `web/*` and `design/*`,
     so phone-only changes don't rebuild the site.
   Every pull request then gets its own preview address too.
2. **Supabase:** Authentication > URL Configuration > Redirect URLs: add
   `https://partynearme.pages.dev/auth/callback` and
   `https://*.partynearme.pages.dev/auth/callback` (previews). Needed for
   "Continue with Google"; email sign-in works without it.
3. **R2 (for posting photos from the web):** Cloudflare dashboard > R2 >
   `partynearme-media` > Settings > CORS policy > Add, and paste:
   ```json
   [{ "AllowedOrigins": ["https://partynearme.pages.dev", "http://localhost:5173"],
      "AllowedMethods": ["PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 86400 }]
   ```
   The browser sends photos straight to the bucket with a signed address, like
   the apps; without this rule the browser blocks the upload.
4. If the name `partynearme` was taken and Pages gave another address, set
   `WEB_ORIGINS` on Render to that address (see `backend/src/config.ts`) and
   use it in step 2.

## meetbry.com (one-time, Mateo)

The site's address is **meetbry.com** (bought on Cloudflare Registrar, so the
DNS is already on Cloudflare). The API stays at partynearme-api.onrender.com.

1. **Cloudflare Pages:** Workers & Pages > `partynearme` > Custom domains >
   Set up a custom domain > `meetbry.com` > Activate. Repeat for
   `www.meetbry.com`. Cloudflare adds the DNS records and the certificate itself.
2. **Supabase:** Authentication > URL Configuration: set **Site URL** to
   `https://meetbry.com`, and add `https://meetbry.com/auth/callback` and
   `https://www.meetbry.com/auth/callback` to Redirect URLs (keep the
   pages.dev and `partynearme://auth-callback` entries).
3. **R2 CORS** (step 3 above): add `https://meetbry.com` and
   `https://www.meetbry.com` to `AllowedOrigins`.
4. Render needs nothing: meetbry.com is in the API's default `WEB_ORIGINS`
   (unless `WEB_ORIGINS` was set by hand on Render; then add both addresses there).

`meetbry.com/privacy` and `/terms` redirect to the API's pages (`public/_redirects`);
those are the addresses for the store listings.

## Sign in with Apple on the web (optional, after the Apple Developer account)

People who joined on iPhone with Apple have no password, so on the website they
need "Continue with Apple" too. The iPhone's native sign-in doesn't need any of
this; the web flow goes through Supabase and needs a **Services ID**:

1. developer.apple.com > **Identifiers > + > Services IDs**: identifier
   `com.partynearme.web`, description Meetbry web. Tick **Sign in with
   Apple** > Configure: primary App ID `com.partynearme.app`, domain
   `vvkckzrhzgdrazhjitse.supabase.co`, return URL
   `https://vvkckzrhzgdrazhjitse.supabase.co/auth/v1/callback`.
2. **Keys > +**: tick Sign in with Apple (primary App ID `com.partynearme.app`),
   download the `.p8` once.
3. Supabase > **Authentication > Sign In / Providers > Apple**: add
   `com.partynearme.web` to **Client IDs** (keep `com.partynearme.app`). Leave the
   **Secret Key** to GitHub: add the repository secrets `APPLE_SIGNIN_KEY_P8` (the whole
   `.p8` file), `APPLE_SIGNIN_KEY_ID` (its Key ID) and `APPLE_TEAM_ID` (if
   `ios-release.yml` doesn't have it already), then **Actions > Renew Apple web sign-in
   secret > Run workflow**. Apple makes this secret expire every 6 months, so the
   workflow makes a fresh one on the 1st of every month by itself.
4. Tell Claude, which flips `appleOnWeb` in `web/src/lib/config.ts` so the button shows.
