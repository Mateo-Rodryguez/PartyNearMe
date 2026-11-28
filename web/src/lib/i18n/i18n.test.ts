import { afterEach, describe, expect, it } from 'vitest';
import { dayLabel, distance, inviteResultText, timeAgo } from '#lib/format.js';
import { browserLanguage, t, tc, tn, use } from './index.js';

afterEach(() => use('en'));

describe('translations', () => {
	it('shows English as written, with placeholders filled', async () => {
		await use('en');
		expect(t('Saved')).toBe('Saved');
		expect(t('{name} on Meetbry', { name: 'Ana' })).toBe('Ana on Meetbry');
		expect(tn('{n} like', '{n} likes', 1)).toBe('1 like');
		expect(tn('{n} like', '{n} likes', 1200)).toBe('1,200 likes');
	});

	it('switches to Spanish, plurals and numbers included', async () => {
		await use('es', 'es-EC');
		expect(t('Saved')).toBe('Guardado');
		expect(tc('tab', 'Post')).toBe('Publicar');
		expect(t('Post')).toBe('Publicación');
		expect(tn('{n} person going', '{n} people going', 1)).toBe('Va 1 persona');
		expect(tn('{n} person going', '{n} people going', 3)).toBe('Van 3 personas');
		expect(distance(2340)).toBe('a 2,3 km');
		expect(inviteResultText(2, 1)).toBe('2 invitaciones enviadas. 1 persona no puede recibir tus mensajes.');
		expect(timeAgo('2026-11-08T19:55:00Z', new Date('2026-11-08T20:00:00Z'))).toBe('5 min');
		expect(dayLabel('2026-11-08T21:00:00', new Date('2026-11-08T20:00:00'))).toBe('Esta noche');
	});

	it('picks the first browser language it has', () => {
		expect(browserLanguage(['fr-FR', 'es-EC', 'en'])).toEqual({ language: 'es', tag: 'es-EC' });
		expect(browserLanguage(['de-DE'])).toEqual({ language: 'en', tag: 'en' });
		expect(browserLanguage(['en-US'])).toEqual({ language: 'en', tag: 'en-US' });
	});
});
