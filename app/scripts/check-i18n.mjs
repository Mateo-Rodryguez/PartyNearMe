// Every text the Android app shows has a translation in every language, with the
// same {placeholders}. Text is found where it's wrapped: t("…"), tc("context", "…")
// and tn("one", "other", n) (see core/.../i18n/I18n.kt). Mirrors web/scripts/check-i18n.mjs.
//   node scripts/check-i18n.mjs            fails on anything missing
//   node scripts/check-i18n.mjs --missing  prints what's missing as JSON, to translate
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const app = new URL('..', import.meta.url).pathname;
const sources = ['core/src/commonMain', 'ui/src/commonMain', 'androidApp/src/main/kotlin'].map((d) => join(app, d));
const localesDir = join(app, 'androidApp/src/main/assets/i18n');

function* files(dir) {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) yield* files(path);
		else if (name.endsWith('.kt') && !path.includes('/i18n/I18n.kt')) yield path;
	}
}

const str = String.raw`"(?:[^"\\\n]|\\.)*"`;
// Kotlin escapes match JSON's, plus \$ for a dollar sign.
const unquote = (s) => JSON.parse(s.replace(/\\\$/g, '$'));
const patterns = [
	[new RegExp(String.raw`(?<![\w.])t\(\s*(${str})`, 'g'), (m) => ({ key: unquote(m[1]) })],
	[new RegExp(String.raw`(?<![\w.])tc\(\s*(${str})\s*,\s*(${str})`, 'g'), (m) => ({ key: `${unquote(m[1])}|${unquote(m[2])}` })],
	[new RegExp(String.raw`(?<![\w.])tn\(\s*(${str})\s*,\s*(${str})`, 'g'), (m) => ({ key: unquote(m[2]), one: unquote(m[1]), plural: true })],
];

const used = new Map();
let failed = false;
const fail = (file, text, index, why) => {
	console.error(`${file.slice(app.length)}:${text.slice(0, index).split('\n').length}: ${why}`);
	failed = true;
};
for (const file of sources.flatMap((dir) => [...files(dir)])) {
	const text = readFileSync(file, 'utf8');
	// Only written-out text can be found and translated: t(someVariable) can't.
	for (const m of text.matchAll(/(?<![\w.])(?:t|tn|tc)\(\s*[A-Za-z_]/g)) fail(file, text, m.index, `wrap written-out text, not a variable: ${m[0]}…`);
	for (const [re, read] of patterns) {
		for (const m of text.matchAll(re)) {
			// "$name" is filled in before the lookup, so the text would never be found.
			if (/(?<!\\)\$[\w{]/.test(m[0])) fail(file, text, m.index, `use a {placeholder}, not a $template: ${m[0]}`);
			const info = read(m);
			used.set(info.key, { ...info, file: file.slice(app.length) });
		}
	}
}

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const missingOut = {};
for (const name of readdirSync(localesDir).filter((n) => n.endsWith('.json'))) {
	const locale = name.replace('.json', '');
	const catalog = JSON.parse(readFileSync(join(localesDir, name), 'utf8'));
	const missing = [];
	for (const [key, info] of used) {
		const entry = catalog[key];
		if (entry === undefined) {
			missing.push(key);
			continue;
		}
		if (!!info.plural !== (typeof entry !== 'string')) {
			console.error(`${locale}: "${key}" should be ${info.plural ? 'plural forms { one, other }' : 'a plain string'}`);
			failed = true;
		}
		const want = placeholders(key.split('|').pop());
		for (const form of typeof entry === 'string' ? [entry] : Object.values(entry)) {
			// Plural forms may leave {n} out ("un invitado").
			const got = placeholders(form);
			if (got !== want && !(info.plural && got === want.split(',').filter((p) => p !== 'n').join(','))) {
				console.error(`${locale}: "${key}" has {${got}} but the English has {${want}}`);
				failed = true;
			}
		}
	}
	const unused = Object.keys(catalog).filter((key) => !used.has(key));
	if (missing.length) {
		failed = true;
		console.error(`${locale}: ${missing.length} text(s) not translated:\n  ${missing.join('\n  ')}`);
		missingOut[locale] = Object.fromEntries(missing.map((k) => [k, used.get(k).plural ? { one: used.get(k).one, other: k } : k]));
	}
	if (unused.length) console.warn(`${locale}: ${unused.length} translation(s) no longer used (safe to delete):\n  ${unused.join('\n  ')}`);
	if (!missing.length) console.log(`${locale}: all ${used.size} texts translated`);
}
if (process.argv.includes('--missing')) console.log(JSON.stringify(missingOut, null, '\t'));
process.exit(failed && !process.argv.includes('--missing') ? 1 : 0);
