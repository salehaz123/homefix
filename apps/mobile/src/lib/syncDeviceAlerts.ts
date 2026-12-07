import type { TFunction } from 'i18next';

import { listAppliances } from './appliances';
import { deviceAlertsSupported, scheduleDeviceAlerts } from './deviceAlerts';
import { getNightCheck } from './nightCheck';
import { getSettings, nowHm } from './notifications';
import { planDeviceAlerts } from './reminderPlan';
import { todayYmd } from './schedule';
import { listTasks, taskTitle } from './tasks';

/**
 * Puts the coming alerts on the phone (warranty, maintenance, night check),
 * in the current language. Runs when the app opens and after changes. Does nothing on the website.
 */
export async function syncDeviceAlerts(token: string, t: TFunction): Promise<number> {
  if (!deviceAlertsSupported) return 0;
  try {
    const today = todayYmd();
    const [settings, appliances, tasks, night] = await Promise.all([
      getSettings(token),
      listAppliances(token),
      listTasks(token),
      getNightCheck(token, today),
    ]);
    const plan = planDeviceAlerts({
      today,
      now: nowHm(),
      settings,
      appliances,
      tasks: tasks.map((task) => ({ id: task.id, name: taskTitle(task, t), nextDueAt: task.nextDueAt })),
      nightDoneToday: night.done,
      t,
    });
    return await scheduleDeviceAlerts(plan);
  } catch {
    return 0;
  }
}
