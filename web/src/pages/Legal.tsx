import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { config } from '#lib/config.js';
import { t } from '#lib/i18n/index.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { PageHeader } from './PageHeader.js';
import s from './Legal.module.css';

/** Tags and attributes our legal pages use; anything else is dropped before it's shown. */
const TAGS = new Set(['P', 'UL', 'OL', 'LI', 'H2', 'H3', 'A', 'STRONG', 'EM', 'NAV', 'BR', 'CODE']);
const ATTRS = new Set(['href', 'id', 'class', 'aria-label']);

/**
 * Keeps only plain text markup from the server's page, so even a bad response can't
 * run anything here. Links are kept only to our own page sections and email.
 */
export function cleanLegalHtml(html: string): string {
	const doc = new DOMParser().parseFromString(html, 'text/html');
	const clean = (node: Element) => {
		for (const child of [...node.children]) {
			if (!TAGS.has(child.tagName)) {
				child.remove();
				continue;
			}
			for (const attr of [...child.attributes]) {
				const keep = ATTRS.has(attr.name) && !(attr.name === 'href' && !/^(#|mailto:)/.test(attr.value));
				if (!keep) child.removeAttribute(attr.name);
			}
			clean(child);
		}
	};
	clean(doc.body);
	return doc.body.innerHTML;
}

/**
 * meetbry.com/legal/privacy and /legal/terms: the policy inside the app, under its
 * own back button, instead of sending people off to the API's address.
 */
export default function Legal() {
	const page = useParams().page === 'terms' ? 'terms' : 'privacy';
	const title = page === 'terms' ? t('Terms') : t('Privacy policy');
	const [html, setHtml] = useState<string | null>(null);
	const [failed, setFailed] = useState(false);
	const [attemptNo, setAttemptNo] = useState(0);
	useEffect(() => {
		let live = true;
		setFailed(false);
		fetch(`${config.apiBaseUrl}/${page}?embed=1`)
			.then((res) => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
			.then((text) => live && setHtml(cleanLegalHtml(text)))
			.catch(() => live && setFailed(true));
		return () => {
			live = false;
		};
	}, [page, attemptNo]);
	return (
		<main className={s.main}>
			<title>{`${title} · Meetbry`}</title>
			<PageHeader title={title} back />
			{html ? (
				<article className={s.legal} dangerouslySetInnerHTML={{ __html: html }} />
			) : failed ? (
				<div className={s.state}>
					<p className="muted">{t("Couldn't load this page. Check your connection.")}</p>
					<button className="btn" onClick={() => setAttemptNo((n) => n + 1)}>
						{t('Try again')}
					</button>
				</div>
			) : (
				<div className={s.state}>
					<Spinner />
				</div>
			)}
		</main>
	);
}
