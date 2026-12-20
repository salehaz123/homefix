import type { PlannedAlert } from './reminderPlan';

// On the website, notifications show in the 🔔 bell inside the page.
// Alerts that arrive while the app is closed need the phone app (deviceAlerts.ts).

export const deviceAlertsSupported = false;

export type DevicePermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export async function devicePermission(): Promise<DevicePermission> {
  return 'unsupported';
}

export async function askDevicePermission(): Promise<DevicePermission> {
  return 'unsupported';
}

export async function scheduleDeviceAlerts(_plan: PlannedAlert[]): Promise<number> {
  return 0;
}

export async function cancelDeviceAlerts(): Promise<void> {}

export function useAlertTaps() {}
