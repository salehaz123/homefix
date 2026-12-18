import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { makeStyles, useColors } from '../theme';
import { Icon, ThingIcon, type IconName } from './Icon';

// Small building blocks shared by every page, so all pages look like one app.

/** A rounded square with an icon inside, tinted with one color. */
export function IconBox({
  icon,
  thing = false,
  color,
  bg,
  size = 44,
}: {
  icon: string;
  /** true = an appliance / room icon (MaterialCommunityIcons), false = an interface icon. */
  thing?: boolean;
  color: string;
  bg: string;
  size?: number;
}) {
  const box: ViewStyle = { width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' };
  const iconSize = Math.round(size * 0.52);
  return (
    <View style={box}>
      {thing ? <ThingIcon name={icon} size={iconSize} color={color} /> : <Icon name={icon as IconName} size={iconSize} color={color} />}
    </View>
  );
}

/**
 * An icon followed by text, in the text's own color and size.
 * Used where a label used to start with an emoji.
 */
export function IconLabel({
  icon,
  text,
  style,
  thing = false,
  color,
}: {
  icon: string;
  text: ReactNode;
  style?: StyleProp<TextStyle>;
  thing?: boolean;
  color?: string;
}) {
  const colors = useColors();
  const flat = StyleSheet.flatten(style) ?? {};
  const tint = color ?? (typeof flat.color === 'string' ? flat.color : colors.text);
  const size = Math.round((flat.fontSize ?? 15) * 1.15);
  const row: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: flat.textAlign === 'center' ? 'center' : 'flex-start',
    flex: flat.flex,
    flexShrink: 1,
    marginTop: flat.marginTop,
    marginBottom: flat.marginBottom,
  };
  return (
    <View style={row}>
      {thing ? <ThingIcon name={icon} size={size} color={tint} /> : <Icon name={icon as IconName} size={size} color={tint} />}
      <Text style={[style, { flex: undefined, flexShrink: 1, marginTop: 0, marginBottom: 0 }]}>{text}</Text>
    </View>
  );
}

/** White box with a soft border: the basic card of the app. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

/** A card's heading: icon, title, and an optional note or button at the end. */
export function CardTitle({ icon, title, end }: { icon: IconName; title: string; end?: ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.cardTitleRow}>
      <Icon name={icon} size={20} color={colors.accent} />
      <Text style={styles.cardTitle} accessibilityRole="header">
        {title}
      </Text>
      {end}
    </View>
  );
}

/** Button at the end of a page title: "+ Add", "Edit"… */
export function HeaderButton({
  label,
  icon,
  onPress,
  tone = 'primary',
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  tone?: 'primary' | 'danger' | 'outline';
}) {
  const styles = useStyles();
  const colors = useColors();
  const filled = tone !== 'outline';
  const bg = tone === 'danger' ? colors.dangerSolid : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.headerButton,
        filled ? { backgroundColor: bg } : styles.headerButtonOutline,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
    >
      <Icon name={icon} size={17} color={filled ? colors.onPrimary : colors.accent} />
      <Text style={[styles.headerButtonText, { color: filled ? colors.onPrimary : colors.accent }]}>{label}</Text>
    </Pressable>
  );
}

/** Round icon-only button (settings gear, close…). */
export function IconButton({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
    >
      <Icon name={icon} size={20} color={color ?? colors.text} />
    </Pressable>
  );
}

/** Nothing here yet: a friendly picture, a sentence, and maybe a button to start. */
export function EmptyState({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: IconName;
  title?: string;
  text: string;
  action?: string;
  onAction?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyCircle}>
        <Icon name={icon} size={34} color={colors.accent} />
      </View>
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      <Text style={styles.emptyText}>{text}</Text>
      {action && onAction ? (
        <Pressable style={styles.emptyButton} onPress={onAction} accessibilityRole="button">
          <Icon name="add" size={18} color={colors.onPrimary} />
          <Text style={styles.emptyButtonText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "Couldn't load — tap to try again". */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  return (
    <Pressable style={styles.error} onPress={onRetry} accessibilityRole="button">
      <Icon name="cloud-offline-outline" size={22} color={colors.danger} />
      <Text style={styles.errorText}>{t('appliances.loadError')}</Text>
    </Pressable>
  );
}

/** Filter chip; `icon` is an interface icon, `thing` an appliance / room icon. */
export function Chip({
  label,
  active,
  onPress,
  icon,
  thing,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: IconName;
  thing?: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const color = active ? colors.onPrimary : colors.textMid;
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="radio"
      accessibilityState={{ selected: active, checked: active }}
      aria-checked={active}
    >
      {icon && <Icon name={icon} size={15} color={color} />}
      {thing && <ThingIcon name={thing} size={15} color={color} />}
      <Text style={[styles.chipText, { color }, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A row of chips that scrolls sideways when it doesn't fit. */
export function ChipRow({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/** Search box with a magnifier and a clear button. */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  return (
    <View style={styles.search}>
      <Icon name="search" size={18} color={colors.text3} />
      <TextInput
        style={styles.searchInput}
        placeholder={placeholder}
        placeholderTextColor={colors.text3}
        value={value}
        onChangeText={onChange}
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={t('common.clear')} hitSlop={8}>
          <Icon name="close-circle" size={18} color={colors.text3} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Cards side by side in `columns` equal columns (one column on phones). */
export function Grid({ columns, gap = 10, children }: { columns: number; gap?: number; children: ReactNode }) {
  const [width, setWidth] = useState(0);
  const items = Children.toArray(children);
  const itemWidth = columns > 1 && width > 0 ? (width - gap * (columns - 1)) / columns : undefined;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {items.map((child, i) => (
        <View key={i} style={{ width: itemWidth ?? '100%' }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Gray shapes that pulse while the real content loads, so the page never looks empty. */
export function Skeleton({ width = '100%', height = 14, radius = 8, style }: { width?: ViewStyle['width']; height?: number; radius?: number; style?: ViewStyle }) {
  const colors = useColors();
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0.55, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: colors.skeleton, opacity: pulse }, style]} />;
}

/** Placeholder for a list of cards. */
export function SkeletonList({ count = 4 }: { count?: number }) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.list} accessibilityLabel={t('common.loading')} accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.skeletonCard}>
          <Skeleton width={44} height={44} radius={13} />
          <View style={styles.skeletonLines}>
            <Skeleton width="55%" height={15} />
            <Skeleton width="80%" height={12} />
            <Skeleton width={90} height={20} radius={999} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Small spinner, for buttons and sections. */
export function Spinner({ color }: { color?: string }) {
  const colors = useColors();
  return <ActivityIndicator color={color ?? colors.accent} />;
}

/** Fades and slides a page's content in when it appears. */
export function FadeIn({ children }: { children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [v]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 18, padding: 18, gap: 12, borderWidth: 1, borderColor: c.line },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'auto' },
  headerButton: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  headerButtonOutline: { borderWidth: 1, borderColor: c.line2, backgroundColor: c.card },
  headerButtonText: { fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.75 },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 16, gap: 10 },
  emptyCircle: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: c.text, textAlign: 'center' },
  emptyText: { fontSize: 15, color: c.text2, textAlign: 'center', maxWidth: 360 },
  emptyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, marginTop: 6 },
  emptyButtonText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
  error: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16, borderRadius: 14, backgroundColor: c.dangerSoft, marginTop: 8 },
  errorText: { color: c.danger, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: c.card,
  },
  chipActive: { backgroundColor: c.primary, borderColor: c.primary },
  chipText: { fontSize: 13, fontWeight: '500' },
  chipTextActive: { fontWeight: '700' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: c.card,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 15, color: c.text, textAlign: 'auto' },
  list: { gap: 10 },
  skeletonCard: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.line },
  skeletonLines: { flex: 1, gap: 8 },
}));
