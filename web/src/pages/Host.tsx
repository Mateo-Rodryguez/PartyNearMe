import { PageHeader } from './PageHeader.js';
import { PartyForm } from './PartyForm.js';
import { t } from '#lib/i18n/index.js';

/** Hosting a new party. */
export default function Host() {
	return (
		<>
			<title>{`${t('Host a party')} · Meetbry`}</title>
			<PageHeader title={t('New party')} back />
			<PartyForm />
		</>
	);
}
