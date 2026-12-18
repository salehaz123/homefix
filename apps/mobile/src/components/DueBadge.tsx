import { useTranslation } from 'react-i18next';

import { dueStatus } from '../lib/schedule';
import type { IconName } from './Icon';
import Pill, { type Tone } from './Pill';

const TONE: Record<string, { tone: Tone; icon: IconName }> = {
  overdue: { tone: 'danger', icon: 'alert-circle' },
  today: { tone: 'warn', icon: 'time' },
  soon: { tone: 'warn', icon: 'time-outline' },
  later: { tone: 'info', icon: 'calendar-outline' },
};

const ltr = (s: string) => `⁦${s}⁩`; // keep dates left-to-right in Arabic/Hebrew

/** "3 days overdue" / "Due today" / "In 5 days" / "On 2027-03-05". */
export default function DueBadge({ nextDueAt }: { nextDueAt: string }) {
  const { t } = useTranslation();
  const { status, days } = dueStatus(nextDueAt);

  const label =
    status === 'overdue'
      ? days === 1
        ? t('maintenance.due.overdueOne')
        : t('maintenance.due.overdue', { days })
      : status === 'today'
        ? t('maintenance.due.today')
        : status === 'soon'
          ? days === 1
            ? t('maintenance.due.tomorrow')
            : t('maintenance.due.soon', { days })
          : t('maintenance.due.later', { date: ltr(nextDueAt.slice(0, 10)) });

  return <Pill label={label} {...TONE[status]} />;
}
