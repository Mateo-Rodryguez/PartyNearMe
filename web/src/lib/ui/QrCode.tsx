import qrcode from 'qrcode-generator';

/** The modules of a QR code for text, drawn as one SVG path (medium error correction). */
export function qrSvg(text: string, quiet = 4): { svg: string; size: number } {
	const qr = qrcode(0, 'M');
	qr.addData(text);
	qr.make();
	const n = qr.getModuleCount();
	const size = n + quiet * 2;
	let d = '';
	for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
	return { svg, size };
}

/** A QR code, black on white whatever the theme, so every phone camera reads it. */
export function QrCode({ text, label, px = 220 }: { text: string; label: string; px?: number }) {
	const { svg } = qrSvg(text);
	return <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} width={px} height={px} alt={label} style={{ borderRadius: 12, display: 'block' }} />;
}
