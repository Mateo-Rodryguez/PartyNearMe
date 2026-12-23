import { coverColors } from '#lib/format.js';
import { nightGradient } from '#lib/tokens.js';

/**
 * A 1080×1920 picture of a party for an Instagram (or WhatsApp, TikTok)
 * story: the cover, title, time and host on the brand gradient, with room at
 * the bottom for the story's own link sticker. Drawn in the browser, so it
 * costs nothing and never leaves the phone until the host shares it.
 */

export interface StoryCard {
	title: string;
	when: string;
	host: string;
	coverUrl: string | null;
	/** "Tap the link to RSVP", in the reader's language. */
	callToAction: string;
}

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/** Draws the card and returns it as a PNG. */
export async function drawStoryCard(card: StoryCard): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = STORY_WIDTH;
	canvas.height = STORY_HEIGHT;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('No canvas');

	// Night background with the brand glow.
	const bg = ctx.createLinearGradient(0, 0, STORY_WIDTH, STORY_HEIGHT);
	bg.addColorStop(0, nightGradient[0]);
	bg.addColorStop(1, nightGradient[1]);
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
	ctx.fillStyle = 'rgba(11, 10, 16, 0.35)';
	ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

	// The cover, square, near the top (Instagram puts its own bar over the top 200px).
	const x = 80, y = 240, size = STORY_WIDTH - 160;
	ctx.save();
	roundRect(ctx, x, y, size, size, 56);
	ctx.clip();
	const cover = card.coverUrl ? await loadImage(card.coverUrl) : null;
	if (cover) {
		const scale = Math.max(size / cover.width, size / cover.height);
		const w = cover.width * scale, h = cover.height * scale;
		ctx.drawImage(cover, x + (size - w) / 2, y + (size - h) / 2, w, h);
	} else {
		const [a, b] = coverColors(card.title);
		const g = ctx.createLinearGradient(x, y, x + size, y + size);
		g.addColorStop(0, a);
		g.addColorStop(1, b);
		ctx.fillStyle = g;
		ctx.fillRect(x, y, size, size);
	}
	ctx.restore();

	// Title (up to three lines), time and host.
	ctx.fillStyle = '#FFFFFF';
	ctx.textBaseline = 'top';
	let top = y + size + 64;
	ctx.font = `800 84px ${FONT}`;
	for (const line of wrap(ctx, card.title, STORY_WIDTH - 160, 3)) {
		ctx.fillText(line, 80, top);
		top += 100;
	}
	top += 16;
	ctx.font = `600 46px ${FONT}`;
	ctx.fillText(fit(ctx, card.when, STORY_WIDTH - 160), 80, top);
	top += 66;
	ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
	ctx.font = `500 40px ${FONT}`;
	ctx.fillText(fit(ctx, card.host, STORY_WIDTH - 160), 80, top);

	// Where the host drops the link sticker, and the brand under it.
	const pillW = STORY_WIDTH - 160, pillH = 112, pillY = STORY_HEIGHT - 300;
	ctx.fillStyle = '#FFFFFF';
	roundRect(ctx, 80, pillY, pillW, pillH, pillH / 2);
	ctx.fill();
	ctx.fillStyle = nightGradient[0];
	ctx.font = `700 42px ${FONT}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(fit(ctx, `${card.callToAction} ↓`, pillW - 64), STORY_WIDTH / 2, pillY + pillH / 2);
	ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
	ctx.font = `800 44px ${FONT}`;
	ctx.fillText('Meetbry', STORY_WIDTH / 2, STORY_HEIGHT - 120);

	return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/png'));
}

/** Loads a picture the canvas may read back; null if it can't (it then draws the gradient). */
function loadImage(url: string): Promise<HTMLImageElement | null> {
	return new Promise((resolve) => {
		const img = new Image();
		img.crossOrigin = 'anonymous';
		img.onload = () => resolve(img);
		img.onerror = () => resolve(null);
		img.src = url;
	});
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, r);
}

/** Splits text into lines that fit [width], the last one cut with an ellipsis. */
export function wrap(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, width: number, maxLines: number): string[] {
	const lines: string[] = [];
	let line = '';
	for (const word of text.trim().split(/\s+/)) {
		const next = line ? `${line} ${word}` : word;
		if (ctx.measureText(next).width <= width || !line) line = next;
		else {
			lines.push(line);
			line = word;
		}
	}
	if (line) lines.push(line);
	if (lines.length <= maxLines) return lines.map((l) => fit(ctx, l, width));
	const kept = lines.slice(0, maxLines);
	kept[maxLines - 1] = fit(ctx, `${kept[maxLines - 1]} ${lines[maxLines]}…`, width);
	return kept;
}

/** Cuts text with an ellipsis until it fits [width]. */
function fit(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, width: number): string {
	if (ctx.measureText(text).width <= width) return text;
	let cut = text;
	while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
	return `${cut.trimEnd()}…`;
}
