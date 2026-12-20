import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import * as Notifications from 'expo-notifications';

import type { PlannedAlert } from './reminderPlan';

// Alerts on the phone itself (Android / iPhone). The website version is deviceAlerts.web.ts.

export const deviceAlertsSupported = true;

export type DevicePermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

const CHANNEL = 'reminders';
let ready = false;

async function setUp() {
  if (ready) return;
  ready = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

export async function devicePermission(): Promise<DevicePermission> {
  try {
    return (await Notifications.getPermissionsAsync()).status as DevicePermission;
  } catch {
    return 'unsupported';
  }
}

export async function askDevicePermission(): Promise<DevicePermission> {
  try {
    await setUp();
    return (await Notifications.requestPermissionsAsync()).status as DevicePermission;
  } catch {
    return 'unsupported';
  }
}

/** Replaces all planned alerts on this phone with the new plan. Returns how many were planned. */
export async function scheduleDeviceAlerts(plan: PlannedAlert[]): Promise<number> {
  try {
    if ((await devicePermission()) !== 'granted') return 0;
    await setUp();
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const alert of plan) {
      const [y, m, d] = alert.date.split('-').map(Number);
      const [hour, minute] = alert.time.split(':').map(Number);
      await Notifications.scheduleNotificationAsync({
        identifier: alert.id,
        content: { title: alert.title, body: alert.body, data: { href: alert.href } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(y, m - 1, d, hour, minute),
          channelId: CHANNEL,
        },
      });
    }
    return plan.length;
  } catch {
    return 0;
  }
}

/** Removes every alert planned on this phone (on log out, so the next person doesn't get them). */
export async function cancelDeviceAlerts(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing planned, or alerts not available.
  }
}

/** Tapping an alert opens the right page in the app. */
export function useAlertTaps() {
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      const href = response?.notification.request.content.data?.href;
      if (typeof href === 'string') router.push(href as Href);
    };
    Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
}
