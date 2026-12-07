import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import ProblemCard from '../../components/ProblemCard';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { CATEGORY_ICONS, listAppliances, type Appliance, type Category } from '../../lib/appliances';
import { fullFileUrl } from '../../lib/documents';
import { findProblem, GUIDE_CATEGORIES, searchProblems } from '../../lib/guides';
import { listManuals, manualSearchUrl, type Manual } from '../../lib/knowledge';

type Tab = 'problems' | 'manuals';

/**
 * Troubleshooting & manuals.
 * /knowledge?category=AIR_CONDITIONER opens the guides for one kind of appliance;
 * /knowledge?problem=AC_DRIPPING opens one guide.
 */
export default function KnowledgePage() {
  const params = useLocalSearchParams<{ category?: string; problem?: string; tab?: string }>();
  const { t } = useTranslation();

  const linked = findProblem(params.problem);
  const startCategory = (GUIDE_CATEGORIES as string[]).includes(params.category ?? '')
    ? (params.category as Category)
    : linked?.category;

  const [tab, setTab] = useState<Tab>(params.tab === 'manuals' ? 'manuals' : 'problems');
  const [category, setCategory] = useState<Category | undefined>(startCategory);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(linked?.key ?? null);

  const problems = searchProblems(query, t, category);

  return (
    <Screen>
      <ScreenHeader title={t('knowledge.short')} />

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['problems', 'manuals'] as Tab[]).map((key) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            style={[styles.tab, tab === key && styles.tabActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>
              {key === 'problems' ? `💡 ${t('knowledge.tabProblems')}` : `📘 ${t('knowledge.tabManuals')}`}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'problems' ? (
        <View style={styles.gap}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('knowledge.searchPlaceholder')}
            placeholderTextColor="#94A3B8"
            style={styles.search}
            accessibilityLabel={t('knowledge.searchPlaceholder')}
          />

          <View style={styles.chips}>
            <Chip label={t('knowledge.all')} active={!category} onPress={() => setCategory(undefined)} />
            {GUIDE_CATEGORIES.map((c) => (
              <Chip
                key={c}
                label={`${CATEGORY_ICONS[c]} ${t(`categories.${c}`)}`}
                active={category === c}
                onPress={() => setCategory(category === c ? undefined : c)}
              />
            ))}
          </View>

          {problems.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.muted}>{t('knowledge.noResults')}</Text>
              <Pressable style={styles.outline} onPress={() => router.push('/repairs/new')} accessibilityRole="button">
                <Text style={styles.outlineText}>🛠️ {t('repairs.reportShort')}</Text>
              </Pressable>
            </View>
          ) : (
            problems.map((p) => (
              <ProblemCard key={p.key} problem={p} open={open === p.key} onToggle={() => setOpen(open === p.key ? null : p.key)} />
            ))
          )}
        </View>
      ) : (
        <ManualsTab />
      )}
    </Screen>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

/** Every manual in the home, searchable, plus the appliances that still have none. */
function ManualsTab() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [query, setQuery] = useState('');
  const [manuals, setManuals] = useState<Manual[] | null>(null);
  const [appliances, setAppliances] = useState<Appliance[]>([]);
  const [error, setError] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listAppliances(token!)
        .then(setAppliances)
        .catch(() => setAppliances([]));
    }, [token]),
  );

  // Search on the server, a moment after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      listManuals(token!, { q: query })
        .then((m) => {
          setManuals(m);
          setError(false);
        })
        .catch(() => setError(true));
    }, 250);
    return () => clearTimeout(timer);
  }, [token, query]);

  const withManual = new Set((manuals ?? []).map((m) => m.appliance.id));
  const missing = query.trim() ? [] : appliances.filter((a) => !withManual.has(a.id));

  return (
    <View style={styles.gap}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('knowledge.manualsSearch')}
        placeholderTextColor="#94A3B8"
        style={styles.search}
        accessibilityLabel={t('knowledge.manualsSearch')}
      />

      {error && <Text style={styles.error}>{t('knowledge.loadError')}</Text>}
      {!manuals && !error && <ActivityIndicator color="#1E40AF" style={styles.loader} />}
      {manuals && manuals.length === 0 && <Text style={styles.muted}>{t('knowledge.noManuals')}</Text>}

      {(manuals ?? []).map((m) => (
        <Pressable key={m.id} style={styles.manual} onPress={() => Linking.openURL(fullFileUrl(m))} accessibilityRole="link">
          <Text style={styles.manualIcon}>{CATEGORY_ICONS[m.appliance.category]}</Text>
          <View style={styles.flex}>
            <Text style={styles.manualTitle}>
              {[m.appliance.name, [m.appliance.brand, m.appliance.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
            </Text>
            <Text style={styles.manualFile} numberOfLines={1}>
              📘 {m.fileName}
            </Text>
          </View>
          <Text style={styles.openIcon}>↗</Text>
        </Pressable>
      ))}

      {missing.length > 0 && (
        <>
          <Text style={styles.subtitle}>{t('knowledge.missingManuals')}</Text>
          {missing.map((a) => {
            const url = manualSearchUrl(a.brand, a.model);
            return (
              <View key={a.id} style={styles.missing}>
                <Pressable
                  style={styles.flex}
                  onPress={() => router.push({ pathname: '/appliances/[id]', params: { id: a.id } })}
                  accessibilityRole="link"
                >
                  <Text style={styles.missingName}>
                    {CATEGORY_ICONS[a.category]} {a.name}
                  </Text>
                  <Text style={styles.muted}>{[a.brand, a.model].filter(Boolean).join(' ') || t('knowledge.needBrandModel')}</Text>
                </Pressable>
                {url && (
                  <Pressable
                    onPress={() => Linking.openURL(url)}
                    style={styles.searchButton}
                    accessibilityRole="link"
                    accessibilityLabel={`${t('knowledge.findOnline')}: ${a.name}`}
                  >
                    <Text style={styles.searchButtonText}>🔍</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  flex: { flex: 1, gap: 2 },
  loader: { marginTop: 16 },
  error: { color: '#B91C1C', textAlign: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: 12, padding: 4, marginBottom: 14 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  tabActive: { backgroundColor: '#FFFFFF' },
  tabText: { fontSize: 14, color: '#475569', fontWeight: '600' },
  tabTextActive: { color: '#1E40AF' },
  search: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0F172A',
    textAlign: 'auto',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: '#1E40AF', borderColor: '#1E40AF' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  empty: { gap: 12, alignItems: 'center', paddingVertical: 20 },
  muted: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  outline: { borderWidth: 1, borderColor: '#B91C1C', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  outlineText: { color: '#B91C1C', fontWeight: '700' },
  subtitle: { fontSize: 15, fontWeight: '700', color: '#334155', marginTop: 10, textAlign: 'auto' },
  manual: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  manualIcon: { fontSize: 24 },
  manualTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A', textAlign: 'auto' },
  manualFile: { fontSize: 13, color: '#1E40AF', textAlign: 'auto' },
  openIcon: { fontSize: 18, color: '#1E40AF' },
  missing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    padding: 12,
  },
  missingName: { fontSize: 14, fontWeight: '600', color: '#0F172A', textAlign: 'auto' },
  searchButton: { borderWidth: 1, borderColor: '#1E40AF', borderRadius: 999, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  searchButtonText: { fontSize: 18 },
});
