/**
 * Translations. Text is written in English right in the code, wrapped in t():
 *
 *   t('Saved')                         → "Guardado"
 *   t('Hi {name}', { name })           → placeholders are filled in
 *   tn('{n} guest', '{n} guests', n)   → plurals, by the language's own rules
 *   tc('verb', 'Post')                 → the same English word with another meaning
 *   tj('{name} liked it', { name: <b/> }) → with elements in the sentence, for JSX
 *
 * Each language is a file in ./locales that maps the English text to its own
 * (`{ one, other }` and so on for plurals). Anything missing shows in English.
 * scripts/check-i18n.mjs (Web CI) fails when a language misses a text in the
 * code, so a new string can't ship untranslated by accident.
 *
 * Adding a language: add it to LANGUAGES and copy locales/es.json. Right-to-left
 * languages (Arabic, Hebrew) set dir: 'rtl'; the layout uses logical CSS
 * properties so it mirrors by itself.
 */

import { createElement, Fragment, type ReactNode } from 'react';

export const LANGUAGES = [
	{ code: 'en', name: 'English', dir: 'ltr' },
	{ code: 'es', name: 'Español', dir: 'ltr' }
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];
/** What the person picked in Settings: a language, or the browser's. */
export type LanguageChoice = Language | 'system';

type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Catalog = Record<string, string | PluralForms>;
type Vars = Record<string, string | number>;

const KEY = 'pnm.language';

const state: { language: Language; tag: string; catalog: Catalog; plurals: Intl.PluralRules } = {
	language: 'en',
	tag: 'en',
	catalog: {},
	plurals: new Intl.PluralRules('en')
};

/** The language showing now. */
export const language = (): Language => state.language;

/** The full tag for dates and numbers: the browser's own ("en-US", "es-EC") when it's the same language. */
export const localeTag = (): string => state.tag;

export function t(text: string, vars?: Vars): string {
	const entry = state.catalog[text];
	return fill(typeof entry === 'string' ? entry : text, vars);
}

/** Text with a context, for English words that translate differently by meaning. */
export function tc(context: string, text: string, vars?: Vars): string {
	const entry = state.catalog[`${context}|${text}`];
	return fill(typeof entry === 'string' ? entry : text, vars);
}

/** A count: `{n}` is the number, written the language's way. */
export function tn(one: string, other: string, n: number, vars?: Vars): string {
	const entry = state.catalog[other];
	const all = { n: n.toLocaleString(state.tag), ...vars };
	if (entry && typeof entry !== 'string') return fill(entry[state.plurals.select(n)] ?? entry.other, all);
	return fill(n === 1 ? one : other, all);
}

/** Like t(), with React elements for the placeholders, so word order can change per language. */
export function tj(text: string, parts: Record<string, ReactNode>): ReactNode[] {
	const entry = state.catalog[text];
	const translated = typeof entry === 'string' ? entry : text;
	return translated
		.split(/(\{\w+\})/)
		.filter(Boolean)
		.map((piece, i) => {
			const name = /^\{(\w+)\}$/.exec(piece)?.[1];
			return createElement(Fragment, { key: i }, name && name in parts ? parts[name] : piece);
		});
}

function fill(text: string, vars?: Vars): string {
	if (!vars) return text;
	return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
}

/** The saved choice, or 'system' when none (or storage is off). */
export function languageChoice(): LanguageChoice {
	try {
		const saved = localStorage.getItem(KEY);
		if (LANGUAGES.some((l) => l.code === saved)) return saved as Language;
	} catch {
		// Storage is off: follow the browser.
	}
	return 'system';
}

/** The first of the browser's languages we have, else English. */
export function browserLanguage(preferred: readonly string[] = navigator.languages ?? [navigator.language]): { language: Language; tag: string } {
	for (const tag of preferred) {
		const base = tag.toLowerCase().split(/[-_]/)[0];
		const hit = LANGUAGES.find((l) => l.code === base);
		if (hit) return { language: hit.code, tag };
	}
	return { language: 'en', tag: preferred[0]?.toLowerCase().startsWith('en') ? preferred[0] : 'en' };
}

const loaders = import.meta.glob<{ default: Catalog }>('./locales/*.json');

/** Loads the language to show, before the app renders. */
export async function startI18n(): Promise<void> {
	const choice = languageChoice();
	const fromBrowser = browserLanguage();
	const lang = choice === 'system' ? fromBrowser.language : choice;
	const tag = fromBrowser.language === lang ? fromBrowser.tag : defaultTag(lang);
	await use(lang, tag);
}

/** Switches language right away (used by startI18n and by tests). */
export async function use(lang: Language, tag: string = defaultTag(lang)): Promise<void> {
	const load = loaders[`./locales/${lang}.json`];
	const catalog = lang === 'en' || !load ? {} : (await load().catch(() => ({ default: {} }))).default;
	state.language = lang;
	state.tag = safeTag(tag, lang);
	state.catalog = catalog;
	state.plurals = new Intl.PluralRules(state.tag);
	if (typeof document !== 'undefined') {
		document.documentElement.lang = lang;
		document.documentElement.dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? 'ltr';
	}
}

/** Saves the choice and reloads, so every screen and cached text starts in the new language. */
export function setLanguage(choice: LanguageChoice): void {
	try {
		if (choice === 'system') localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, choice);
	} catch {
		// Can't remember it; still switch for this visit.
	}
	location.reload();
}

/** Latin American Spanish when there's no browser region to go by. */
function defaultTag(lang: Language): string {
	return lang === 'es' ? 'es-419' : lang;
}

function safeTag(tag: string, lang: Language): string {
	try {
		return Intl.getCanonicalLocales(tag)[0] ?? lang;
	} catch {
		return lang;
	}
}
