import { useEffect, useState } from 'react';
import { analytics } from '#lib/analytics.js';
import type { Event } from '#lib/api/types.js';
import { eventTime, nameOf } from '#lib/format.js';
import { t } from '#lib/i18n/index.js';
import { drawStoryCard, STORY_HEIGHT, STORY_WIDTH } from '#lib/storyCard.js';
import { toast } from '#lib/toast.js';
import { Icon } from './Icon.js';
import { Sheet } from './Sheet.js';

/**
 * The party as a story picture: a preview, then the share sheet (pick
 * Instagram, then Story) or a download. Sharing also copies the invite link,
 * ready to paste into the story's Link sticker.
 */
export function StorySheet({ event, link, open, onClose }: { event: Event; link: string; open: boolean; onClose: () => void }) {
	const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);

	useEffect(() => {
		if (!open) return;
		let url = '';
		let live = true;
		drawStoryCard({
			title: event.title,
			when: eventTime(event.starts_at),
			host: t('Hosted by {name}', { name: nameOf(event.organiser) }),
			coverUrl: event.cover_url ?? null,
			callToAction: event.is_private ? t('Tap the link to ask to join') : t('Tap the link to RSVP')
		}).then(
			(blob) => {
				url = URL.createObjectURL(blob);
				if (live) setImage({ blob, url });
			},
			() => toast.show(t("Couldn't make the picture"))
		);
		return () => {
			live = false;
			if (url) URL.revokeObjectURL(url);
			setImage(null);
		};
	}, [open, event]);

	const fileName = `meetbry-${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'party'}-story.png`;
	const file = image ? new File([image.blob], fileName, { type: 'image/png' }) : null;
	const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

	async function shareImage() {
		if (!file) return;
		// Copied first, while the tap still counts, so it's ready for the Link sticker.
		navigator.clipboard?.writeText(link).catch(() => undefined);
		try {
			await navigator.share({ files: [file] });
			analytics.capture('host_material_made', { kind: 'story', action: 'shared' });
			toast.show(t('Link copied. Add a Link sticker to your story and paste it.'));
		} catch {
			// Closed the share sheet.
		}
	}

	return (
		<Sheet open={open} onClose={onClose} title={t('Story picture')}>
			<p className="muted" style={{ margin: 0 }}>
				{t('Share it to your Instagram story, then add a Link sticker with your invite link so people can tap straight to the party.')}
			</p>
			<div style={{ display: 'grid', justifyItems: 'center' }}>
				{image ? (
					<img src={image.url} alt={t('Story picture for {title}', { title: event.title })} width={STORY_WIDTH / 6} height={STORY_HEIGHT / 6} style={{ borderRadius: 16 }} />
				) : (
					<div style={{ width: STORY_WIDTH / 6, height: STORY_HEIGHT / 6, borderRadius: 16, background: 'var(--surface-highest)' }} />
				)}
			</div>
			{canShare && (
				<button className="btn primary block" onClick={shareImage}>
					<Icon name="share" size={18} /> {t('Share to story')}
				</button>
			)}
			{image && (
				<a
					className={`btn block ${canShare ? 'outline' : 'primary'}`}
					href={image.url}
					download={fileName}
					onClick={() => {
						analytics.capture('host_material_made', { kind: 'story', action: 'downloaded' });
						navigator.clipboard?.writeText(link).catch(() => undefined);
					}}
				>
					{t('Download picture')}
				</a>
			)}
			<button className="btn block" onClick={onClose}>
				{t('Done')}
			</button>
		</Sheet>
	);
}
