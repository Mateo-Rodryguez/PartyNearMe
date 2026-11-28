// Every text the code shows has a translation in every language, with the same
// {placeholders}. Text is found where it's wrapped: t('…'), tc('context', '…'),
// tn('one', 'other', n) and tj('…') (see src/lib/i18n/index.ts).
//   node scripts/check-i18n.mjs            fails on anything missing
//   node scripts/check-i18n.mjs --missing  prints what's missing as JSON, to translate
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/', import.meta.url).pathname;
const localesDir = join(root, 'lib/i18n/locales');

function* files(dir) {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) yield* files(path);
		else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.endsWith('i18n/index.ts')) yield path;
	}
}

const str = String.raw`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"`;
const unquote = (s) => JSON.parse(s.startsWith("'") ? `"${s.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"')}"` : s);
const patterns = [
	// t('…') and its aliases.
	[new RegExp(String.raw`(?<![\w.])(?:t|tj|say)\(\s*(${str})`, 'g'), (m) => ({ key: unquote(m[1]) })],
	[new RegExp(String.raw`(?<![\w.])tc\(\s*(${str})\s*,\s*(${str})`, 'g'), (m) => ({ key: `${unquote(m[1])}|${unquote(m[2])}` })],
	[new RegExp(String.raw`(?<![\w.])tn\(\s*(${str})\s*,\s*(${str})`, 'g'), (m) => ({ key: unquote(m[2]), one: unquote(m[1]), plural: true })]
];

const used = new Map();
let failed = false;
for (const file of files(root)) {
	const text = readFileSync(file, 'utf8');
	// Only written-out text can be found and translated: t(someVariable) can't.
	for (const m of text.matchAll(/(?<![\w.])(?:t|tj|tn|tc|say)\(\s*[A-Za-z_`]/g)) {
		const line = text.slice(0, m.index).split('\n').length;
		console.error(`${file.slice(root.length)}:${line}: wrap written-out text, not a variable: ${m[0]}…`);
		failed = true;
	}
	for (const [re, read] of patterns) for (const m of text.matchAll(re)) used.set(read(m).key, { ...read(m), file: file.slice(root.length) });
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
		const want = placeholders(key.split('|').pop());
		const forms = typeof entry === 'string' ? [entry] : Object.values(entry);
		if (!!info.plural !== (typeof entry !== "string")) {
			console.error(`${locale}: "${key}" should be ${info.plural ? 'plural forms { one, other }' : 'a plain string'}`);
			failed = true;
		}
		for (const form of forms) {
			// Plural forms may leave {n} out ("un invitado").
			const got = placeholders(form);
			const ok = got === want || (info.plural && got === want.split(',').filter((p) => p !== 'n').join(','));
			if (!ok) {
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
