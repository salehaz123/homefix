import { useTranslation } from 'react-i18next';

import { warrantyStatus } from '../lib/warranty';
import type { IconName } from './Icon';
import Pill, { type Tone } from './Pill';

const TONE: Record<string, { tone: Tone; icon: IconName }> = {
  active: { tone: 'ok', icon: 'shield-checkmark' },
  expiring: { tone: 'warn', icon: 'shield-half' },
  expired: { tone: 'danger', icon: 'shield-outline' },
  none: { tone: 'neutral', icon: 'shield-outline' },
};

// Keeps a date left-to-right inside Arabic/Hebrew text.
const ltr = (s: string) => `⁦${s}⁩`;

/** Small colored label: warranty valid / ending soon / expired / none. */
export default function WarrantyBadge({ warrantyUntil }: { warrantyUntil: string | null }) {
  const { t } = useTranslation();
  const { status, daysLeft } = warrantyStatus(warrantyUntil);

  let label: string;
  if (status === 'expiring') {
    label =
      daysLeft === 0
        ? t('warranty.endsToday')
        : daysLeft === 1
          ? t('warranty.endsTomorrow')
          : t('warranty.expiring', { days: daysLeft });
  } else if (status === 'active') {
    label = t('warranty.active', { date: ltr(warrantyUntil!.slice(0, 10)) });
  } else {
    label = t(`warranty.${status}`);
  }

  return <Pill label={label} {...TONE[status]} />;
}
