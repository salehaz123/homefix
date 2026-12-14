import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import type { Appliance } from '../lib/appliances';
import { fullFileUrl } from '../lib/documents';
import { problemsFor } from '../lib/guides';
import { listManuals, listPastFixes, manualSearchUrl, type Manual, type PastFix } from '../lib/knowledge';
import { formatShekel } from '../lib/repairs';
import ProblemCard from './ProblemCard';

/** On an appliance page: its manual, common problems for its kind, and what fixed it (or the same model) before. */
export default function TroubleshootSection({ appliance }: { appliance: Appliance }) {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [manuals, setManuals] = useState<Manual[]>([]);
  const [fixes, setFixes] = useState<PastFix[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      listManuals(token!, { applianceId: appliance.id })
        .then(setManuals)
        .catch(() => setManuals([]));
      listPastFixes(token!, appliance.id)
        .then(setFixes)
        .catch(() => setFixes([]));
    }, [token, appliance.id]),
  );

  const problems = problemsFor(appliance.category);
  const searchUrl = manualSearchUrl(appliance.brand, appliance.model);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>🧰 {t('knowledge.sectionTitle')}</Text>
        <Pressable
          onPress={() => router.push({ pathname: '/knowledge', params: { category: appliance.category } })}
          accessibilityRole="link"
        >
          <Text style={styles.link}>{t('knowledge.seeAll')}</Text>
        </Pressable>
      </View>

      <Pressable
        style={styles.ask}
        onPress={() => router.push({ pathname: '/assistant', params: { about: appliance.name } })}
        accessibilityRole="button"
      >
        <Text style={styles.askText}>🤖 {t('assistant.askAbout', { name: appliance.name })}</Text>
      </Pressable>

      {/* Manual */}
      <Text style={styles.subtitle}>📘 {t('knowledge.manual')}</Text>
      {manuals.length > 0 ? (
        manuals.map((m) => (
          <Pressable key={m.id} style={styles.manual} onPress={() => Linking.openURL(fullFileUrl(m))} accessibilityRole="link">
            <Text style={styles.manualName} numberOfLines={1}>
              {m.fileName}
            </Text>
            <Text style={styles.open}>↗</Text>
          </Pressable>
        ))
      ) : (
        <>
          <Text style={styles.muted}>{searchUrl ? t('knowledge.noManualForAppliance') : t('knowledge.needBrandModel')}</Text>
          {searchUrl && (
            <Pressable style={styles.findButton} onPress={() => Linking.openURL(searchUrl)} accessibilityRole="link">
              <Text style={styles.findText}>🔍 {t('knowledge.findOnline')}</Text>
            </Pressable>
          )}
        </>
      )}

      {/* What fixed it before */}
      {fixes.length > 0 && (
        <>
          <Text style={[styles.subtitle, styles.spaced]}>✅ {t('knowledge.pastFixes')}</Text>
          {fixes.map((f) => (
            <Pressable
              key={f.id}
              style={styles.fix}
              onPress={() => router.push({ pathname: '/repairs/[id]', params: { id: f.id } })}
              accessibilityRole="link"
            >
              <Text style={styles.fixTitle}>{f.title}</Text>
              {f.description ? <Text style={styles.fixText}>{f.description}</Text> : null}
              <Text style={styles.fixMeta}>
                {[
                  f.appliance.id !== appliance.id ? f.appliance.name : null,
                  (f.fixedAt ?? f.reportedAt).slice(0, 10),
                  f.cost != null ? formatShekel(Number(f.cost)) : null,
                  f.technicianName ?? f.company,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </Pressable>
          ))}
        </>
      )}

      {/* Common problems */}
      <Text style={[styles.subtitle, styles.spaced]}>💡 {t('knowledge.commonProblems')}</Text>
      {problems.map((p) => (
        <ProblemCard
          key={p.key}
          problem={p}
          applianceId={appliance.id}
          open={open === p.key}
          onToggle={() => setOpen(open === p.key ? null : p.key)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  link: { color: '#1E40AF', fontWeight: '600', fontSize: 14 },
  subtitle: { fontSize: 15, fontWeight: '700', color: '#334155', textAlign: 'auto' },
  ask: { backgroundColor: '#1E40AF', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 12, alignItems: 'center' },
  askText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  spaced: { marginTop: 6 },
  muted: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  manual: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 12,
  },
  manualName: { flex: 1, fontSize: 14, color: '#1E3A8A', fontWeight: '600', textAlign: 'auto' },
  open: { fontSize: 16, color: '#1E40AF' },
  findButton: { borderWidth: 1, borderColor: '#1E40AF', borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  findText: { color: '#1E40AF', fontWeight: '700', fontSize: 14 },
  fix: { backgroundColor: '#F0FDF4', borderRadius: 10, padding: 12, gap: 2, borderWidth: 1, borderColor: '#BBF7D0' },
  fixTitle: { fontSize: 14, fontWeight: '700', color: '#14532D', textAlign: 'auto' },
  fixText: { fontSize: 13, color: '#166534', textAlign: 'auto' },
  fixMeta: { fontSize: 12, color: '#4B5563', textAlign: 'auto' },
});
