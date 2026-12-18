import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import Toggle from '../../components/Toggle';
import {
  askDevicePermission,
  deviceAlertsSupported,
  devicePermission,
  type DevicePermission,
} from '../../lib/deviceAlerts';
import { toggleItem } from '../../lib/nightCheck';
import {
  getSettings,
  NIGHT_ITEMS,
  NIGHT_TIMES,
  saveSettings,
  type NotificationSettings,
} from '../../lib/notifications';
import { syncDeviceAlerts } from '../../lib/syncDeviceAlerts';
import { makeStyles, useColors } from '../../theme';
import { IconLabel } from '../../components/ui';
import { Icon, NIGHT_ICON, type IconName } from '../../components/Icon';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** What to be reminded about, when the night check comes, and alerts on this phone. */
export default function NotificationSettingsPage() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { token } = useAuth();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [permission, setPermission] = useState<DevicePermission>('unsupported');
  const saveId = useRef(0);

  useFocusEffect(
    useCallback(() => {
      getSettings(token!)
        .then(setSettings)
        .catch(() => setSaveState('error'));
      devicePermission().then(setPermission);
    }, [token]),
  );

  // Every change is saved right away; only the latest change counts.
  async function update(next: NotificationSettings) {
    setSettings(next);
    setSaveState('saving');
    const id = ++saveId.current;
    try {
      await saveSettings(token!, next);
      if (id === saveId.current) setSaveState('saved');
      syncDeviceAlerts(token!, t);
    } catch {
      if (id === saveId.current) setSaveState('error');
    }
  }

  async function allowOnDevice() {
    const status = await askDevicePermission();
    setPermission(status);
    if (status === 'granted') syncDeviceAlerts(token!, t);
  }

  // Hide "Saved ✓" after a moment.
  useEffect(() => {
    if (saveState !== 'saved') return;
    const timer = setTimeout(() => setSaveState('idle'), 1500);
    return () => clearTimeout(timer);
  }, [saveState]);

  if (!settings) {
    return (
      <Screen>
        <ScreenHeader title={t('notifications.settingsShort')} parent="/notifications" />
        {saveState === 'error' ? (
          <Text style={styles.error}>{t('notifications.loadError')}</Text>
        ) : (
          <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
        )}
      </Screen>
    );
  }

  const status =
    saveState === 'saving' ? t('notifications.saving') : saveState === 'saved' ? `✓ ${t('notifications.saved')}` : '';

  return (
    <Screen>
      <ScreenHeader title={t('notifications.settingsShort')} parent="/notifications" />
      <Text style={[styles.status, saveState === 'error' && styles.error]}>
        {saveState === 'error' ? t('notifications.saveError') : status}
      </Text>

      <View style={styles.gap}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('notifications.remindMe')}</Text>
          <ToggleRow
            icon="shield-checkmark-outline"
            label={t('notifications.warrantyToggle')}
            hint={t('notifications.warrantyToggleHint')}
            value={settings.warranty}
            onChange={(warranty) => update({ ...settings, warranty })}
          />
          <ToggleRow
            icon="build-outline"
            label={t('notifications.maintenanceToggle')}
            hint={t('notifications.maintenanceToggleHint')}
            value={settings.maintenance}
            onChange={(maintenance) => update({ ...settings, maintenance })}
          />
          <ToggleRow
            icon="moon-outline"
            label={t('notifications.nightToggle')}
            hint={t('notifications.nightToggleHint')}
            value={settings.nightCheck}
            onChange={(nightCheck) => update({ ...settings, nightCheck })}
          />
        </View>

        {settings.nightCheck && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('notifications.nightTime')}</Text>
            <View style={styles.chips}>
              {NIGHT_TIMES.map((time) => {
                const active = settings.nightCheckTime === time;
                return (
                  <Pressable
                    key={time}
                    onPress={() => update({ ...settings, nightCheckTime: time })}
                    style={[styles.chip, active && styles.chipActive]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{time}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.cardTitle, styles.spaced]}>{t('notifications.nightItems')}</Text>
            <View style={styles.chips}>
              {NIGHT_ITEMS.map((item) => {
                const active = settings.nightItems.includes(item);
                const isLast = active && settings.nightItems.length === 1; // at least one item must stay
                return (
                  <Pressable
                    key={item}
                    onPress={() => !isLast && update({ ...settings, nightItems: toggleItem(settings.nightItems, item) })}
                    style={[styles.chip, active && styles.chipActive]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                  >
                    <IconLabel
                      thing
                      icon={NIGHT_ICON[item]}
                      style={[styles.chipText, active && styles.chipTextActive]}
                      text={t(`nightCheck.items.${item}.name`)}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={styles.card}>
          <IconLabel icon="phone-portrait-outline" style={styles.cardTitle} text={t('notifications.thisDevice')} />
          {!deviceAlertsSupported ? (
            <Text style={styles.hint}>{t('notifications.webHint')}</Text>
          ) : permission === 'granted' ? (
            <Text style={styles.ok}>✓ {t('notifications.deviceOn')}</Text>
          ) : permission === 'denied' ? (
            <Text style={styles.hint}>{t('notifications.deviceDenied')}</Text>
          ) : (
            <>
              <Text style={styles.hint}>{t('notifications.deviceAsk')}</Text>
              <Pressable style={styles.button} onPress={allowOnDevice} accessibilityRole="button">
                <IconLabel icon="notifications-outline" style={styles.buttonText} text={t('notifications.allow')} />
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Screen>
  );
}

function ToggleRow(props: { icon: string; label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleIcon}>
        <Icon name={props.icon as IconName} size={20} color={colors.accent} />
      </View>
      <View style={styles.toggleTexts}>
        <Text style={styles.toggleLabel}>{props.label}</Text>
        <Text style={styles.hint}>{props.hint}</Text>
      </View>
      <Toggle value={props.value} onChange={props.onChange} label={props.label} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 32 },
  error: { color: c.danger },
  status: { minHeight: 18, fontSize: 13, color: c.okText, textAlign: 'center', marginBottom: 4 },
  gap: { gap: 16 },
  card: { backgroundColor: c.card, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: c.line },
  cardTitle: { fontSize: 16, fontWeight: '700', color: c.text, textAlign: 'auto' },
  spaced: { marginTop: 8 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  toggleTexts: { flex: 1, gap: 2 },
  toggleLabel: { fontSize: 15, fontWeight: '600', color: c.text, textAlign: 'auto' },
  hint: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  ok: { fontSize: 14, color: c.okText, fontWeight: '600', textAlign: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.line2 },
  chipActive: { backgroundColor: c.primary, borderColor: c.primary },
  chipText: { fontSize: 14, color: c.textMid },
  chipTextActive: { color: c.onPrimary, fontWeight: '600' },
  button: { backgroundColor: c.primary, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
}));
