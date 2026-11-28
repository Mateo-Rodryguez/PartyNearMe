# Translations

Meetbry is available in English and Spanish. Every app follows the phone's (or
browser's) language, and Settings > Language overrides it. What people write
(posts, captions, comments, messages, party names) is never translated.

Spanish is Latin American Spanish (es-419) with "tú".

## How text is written

The English text stays in the code, and each language maps the English to its
own. Missing translations show in English; CI fails when a language misses a
text, so nothing ships half translated by accident.

| Where | English | Other languages | Check |
| --- | --- | --- | --- |
| Web (`web/`) | `t('Saved')`, `tn('{n} guest', '{n} guests', n)`, `tc('context', 'Post')`, `tj()` for JSX, from `#lib/i18n/index.js` | `web/src/lib/i18n/locales/<code>.json` | `node scripts/check-i18n.mjs` (part of `npm run check`) |
| Server (`backend/`) | Push texts in `src/i18n.ts`; errors thrown in English | Same file | Type checker |

Placeholders are `{name}`. Plurals use the language's own rules
(`Intl.PluralRules`), so languages with more forms (Arabic has six) just list them:
`{ "zero": …, "one": …, "two": …, "few": …, "many": …, "other": … }`.

Dates, times and numbers come from the language's own conventions (`Intl`), so
nothing builds them by hand.

## Adding a language

1. Web: add it to `LANGUAGES` in `web/src/lib/i18n/index.ts` (with `dir: 'rtl'`
   for Arabic or Hebrew), then `node scripts/check-i18n.mjs --missing` prints every
   text to translate as JSON; save the translations as `locales/<code>.json`.
2. Server: add the code to `LOCALES` and a dictionary in `backend/src/i18n.ts`.
3. Have a native speaker read it in the app before release.

## The server's language

The apps send `Accept-Language`, so error messages come back in the language on
screen. Each phone's push registration carries its language
(`device_tokens.locale`), so notifications arrive in it.
