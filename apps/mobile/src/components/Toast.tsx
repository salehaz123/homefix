import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../lib/api';
import { isRTL } from '../i18n';
import { makeStyles, textDir, useColors } from '../theme';
import { Icon } from './Icon';

type Toast = { id: number; message: string };
type ToastApi = {
  /** Shows a short message at the bottom of the screen. */
  show: (message: string) => void;
  /** Shows why a save failed (no internet, a date in the future...). */
  showError: (err: unknown) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/** Short messages at the bottom of the screen — used so a failed save is never silent. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message });
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const showError = useCallback(
    (err: unknown) => {
      const code = err instanceof ApiError ? err.code : 'SERVER_ERROR';
      show(t(`saveErrors.${code}`, { defaultValue: t('saveErrors.SERVER_ERROR') }));
    },
    [show, t],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <ToastContext.Provider value={{ show, showError }}>
      {children}
      {toast && (
        <View style={styles.wrap} pointerEvents="box-none">
          <Pressable
            style={styles.toast}
            onPress={() => setToast(null)}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
          >
            <Icon name="alert-circle" size={20} color={colors.onPrimary} />
            <Text style={[styles.text, textDir(isRTL(i18n.language))]}>{toast.message}</Text>
          </Pressable>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside <ToastProvider>');
  return value;
}

const useStyles = makeStyles((c) => ({
  wrap: {
    position: Platform.OS === 'web' ? ('fixed' as 'absolute') : 'absolute',
    left: 0,
    right: 0,
    bottom: 96,
    alignItems: 'center',
    paddingHorizontal: 16,
    zIndex: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 520,
    backgroundColor: c.dangerSolid,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { flexShrink: 1, color: c.onPrimary, fontSize: 15, fontWeight: '600' },
}));
