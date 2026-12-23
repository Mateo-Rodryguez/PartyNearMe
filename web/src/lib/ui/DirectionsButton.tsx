import { useState } from 'react';
import { analytics } from '#lib/analytics.js';
import { directionsLinks } from '#lib/directions.js';
import { t } from '#lib/i18n/index.js';
import { Icon } from './Icon.js';
import { Sheet } from './Sheet.js';

/**
 * "Get directions": asks which navigation app to use (Apple Maps, Google Maps
 * or Waze, this device's usual one first) and opens the party's spot in it.
 */
export function DirectionsButton({ lat, lng, label, className = 'btn primary block' }: { lat: number; lng: number; label?: string | null; className?: string }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button className={className} onClick={() => setOpen(true)}>
				<Icon name="directions" size={20} /> {t('Get directions')}
			</button>
			<Sheet open={open} onClose={() => setOpen(false)} title={t('Open in')}>
				{directionsLinks(lat, lng, label).map((link) => (
					<a
						key={link.app}
						className="btn outline block"
						href={link.url}
						target="_blank"
						rel="noopener"
						onClick={() => {
							analytics.capture('directions_opened', { app: link.app });
							setOpen(false);
						}}
					>
						{link.name} <Icon name="openNew" size={16} />
					</a>
				))}
				<button className="btn block" onClick={() => setOpen(false)}>
					{t('Cancel')}
				</button>
			</Sheet>
		</>
	);
}
