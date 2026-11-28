# Translations

Meetbry is available in English and Spanish. Every app follows the phone's (or
browser's) language, and Settings > Language overrides it (on Android 13+ this is
the system's per-app language, also under the phone's Settings > Apps; on iPhone,
Settings > Language opens the phone's Settings > Meetbry > Language, which is where
iOS keeps it). What people write
(posts, captions, comments, messages, party names) is never translated.

Spanish is Latin American Spanish (es-419) with "tú".

## How text is written

The English text stays in the code, and each language maps the English to its
own. Missing translations show in English; CI fails when a language misses a
text, so nothing ships half translated by accident.

| Where | English | Other languages | Check |
| --- | --- | --- | --- |
| Web (`web/`) | `t('Saved')`, `tn('{n} guest', '{n} guests', n)`, `tc('context', 'Post')`, `tj()` for JSX, from `#lib/i18n/index.js` | `web/src/lib/i18n/locales/<code>.json` | `node scripts/check-i18n.mjs` (part of `npm run check`) |
| Android (`app/`) | `t("Saved")`, `tn("{n} guest", "{n} guests", n)`, `tc("context", "Post")` from `com.partynearme.core.i18n` | `app/androidApp/src/main/assets/i18n/<code>.json` | `node app/scripts/check-i18n.mjs` (Android CI) |
| iPhone (`ios/`) | `t("Saved")`, `tn("{n} guest", "{n} guests", n)`, `tc("context", "Post")` from `Core/I18n.swift` | `ios/PartyNearMe/Translations/<code>.json` | `node ios/scripts/check-i18n.mjs` (iOS CI) |
| Server (`backend/`) | Push texts in `src/i18n.ts`; errors thrown in English | Same file | Type checker |

Placeholders are `{name}`. Plurals use the language's own rules
(`Intl.PluralRules`), so languages with more forms (Arabic has six) just list them:
`{ "zero": …, "one": …, "two": …, "few": …, "many": …, "other": … }`.

Dates, times and numbers come from the language's own conventions (`Intl` on the
web; on Android, `I18n.number`/`I18n.decimal` and translated date templates such as
`"{weekday} {day} {month}"`), so word order and separators can change per language.
In Kotlin and Swift never put a `$template` or `\(interpolation)` inside `t()`: the check fails on it, use a `{placeholder}`.

## Adding a language

1. Web: add it to `LANGUAGES` in `web/src/lib/i18n/index.ts` (with `dir: 'rtl'`
   for Arabic or Hebrew), then `node scripts/check-i18n.mjs --missing` prints every
   text to translate as JSON; save the translations as `locales/<code>.json`.
2. Android: add it to `I18n.languages` (core) and `res/xml/locales_config.xml`, then
   `node app/scripts/check-i18n.mjs --missing` and save `assets/i18n/<code>.json`.
   Check `pluralCategory` covers it.
3. iPhone: add it to `I18n.languages`, `CFBundleLocalizations` in `ios/project.yml`
   and an `<code>.lproj/InfoPlist.strings` (permission prompts), then
   `node ios/scripts/check-i18n.mjs --missing` and save `Translations/<code>.json`.
4. Server: add the code to `LOCALES` and a dictionary in `backend/src/i18n.ts`.
5. Have a native speaker read it in the app before release.

## The server's language

The apps send `Accept-Language`, so error messages come back in the language on
screen. Each phone's push registration carries its language
(`device_tokens.locale`), so notifications arrive in it.
