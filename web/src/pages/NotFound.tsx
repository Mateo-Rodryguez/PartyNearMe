import { Link } from 'react-router';
import { Empty } from '#lib/ui/Empty.js';
import { PageHeader } from './PageHeader.js';
import { t } from '#lib/i18n/index.js';

/** An address the site doesn't have, such as an old or mistyped link. */
export default function NotFound() {
	return (
		<>
			<title>{`${t('Not found')} · Meetbry`}</title>
			<PageHeader title="Meetbry" back />
			<Empty title={t("This page doesn't exist")}>
				{t('The link may be old or mistyped.')}{' '}
				<Link to="/feed" style={{ color: 'var(--primary)', fontWeight: 600 }}>
					{t('Go home')}
				</Link>
			</Empty>
		</>
	);
}
