import { config } from '#lib/config.js';
import { interactions } from '#lib/interactions.js';

// Share links are the API's public pages (a preview, and a button into the
// app), the same links the phone apps share.
// A party's own share link (meetbry.com/i/<token>) can be turned off by its host;
// the id link is the fallback when there is none.
export const inviteLink = (token: string) => `https://meetbry.com/i/${token}`;
export const partyLink = (event: { id: string; share_token?: string | null }) =>
	event.share_token ? inviteLink(event.share_token) : `${config.apiBaseUrl}/e/${event.id}`;
export const postLink = (id: string) => `${config.apiBaseUrl}/p/${id}`;

/** The system share sheet where there is one, else copies the link. Returns what happened. */
export async function share(text: string, url: string, ids: { postId?: string; eventId?: string }): Promise<'shared' | 'copied' | null> {
	interactions.share(ids);
	if (navigator.share) {
		try {
			await navigator.share({ text, url });
			return 'shared';
		} catch {
			return null;
		}
	}
	try {
		await navigator.clipboard.writeText(url);
		return 'copied';
	} catch {
		return null;
	}
}
