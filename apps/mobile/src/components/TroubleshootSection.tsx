import { useCallback, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import type { Appliance } from '../lib/appliances';
import { fullFileUrl } from '../lib/documents';
import { problemsFor } from '../lib/guides';
import { listManuals, listPastFixes, manualSearchUrl, type Manual, type PastFix } from '../lib/knowledge';
import { formatShekel } from '../lib/repairs';
import ProblemCard from './ProblemCard';
import { makeStyles, useColors } from '../theme';
import { IconLabel } from './ui';
import { Icon } from './Icon';

/** On an appliance page: its manual, common problems for its kind, and what fixed it (or the same model) before. */
export default function TroubleshootSection({ appliance }: { appliance: Appliance }) {
  const styles = useStyles();
  const colors = useColors();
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
        <IconLabel icon="build-outline" style={styles.title} text={t('knowledge.sectionTitle')} />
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
        <IconLabel icon="sparkles-outline" style={styles.askText} text={t('assistant.askAbout', { name: appliance.name })} />
      </Pressable>

      {/* Manual */}
      <IconLabel icon="book-outline" style={styles.subtitle} text={t('knowledge.manual')} />
      {manuals.length > 0 ? (
        manuals.map((m) => (
          <Pressable key={m.id} style={styles.manual} onPress={() => Linking.openURL(fullFileUrl(m))} accessibilityRole="link">
            <Text style={styles.manualName} numberOfLines={1}>
              {m.fileName}
            </Text>
            <Icon name="open-outline" size={18} color={colors.accent} />
          </Pressable>
        ))
      ) : (
        <>
          <Text style={styles.muted}>{searchUrl ? t('knowledge.noManualForAppliance') : t('knowledge.needBrandModel')}</Text>
          {searchUrl && (
            <Pressable style={styles.findButton} onPress={() => Linking.openURL(searchUrl)} accessibilityRole="link">
              <IconLabel icon="search" style={styles.findText} text={t('knowledge.findOnline')} />
            </Pressable>
          )}
        </>
      )}

      {/* What fixed it before */}
      {fixes.length > 0 && (
        <>
          <IconLabel icon="checkmark-circle-outline" style={[styles.subtitle, styles.spaced]} text={t('knowledge.pastFixes')} />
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
      <IconLabel icon="bulb-outline" style={[styles.subtitle, styles.spaced]} text={t('knowledge.commonProblems')} />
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

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: c.line },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'auto' },
  link: { color: c.accent, fontWeight: '600', fontSize: 14 },
  subtitle: { fontSize: 15, fontWeight: '700', color: c.textMid, textAlign: 'auto' },
  ask: { backgroundColor: c.primary, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 12, alignItems: 'center' },
  askText: { color: c.onPrimary, fontWeight: '700', fontSize: 15, textAlign: 'center' },
  spaced: { marginTop: 6 },
  muted: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  manual: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.accentSoft,
    borderRadius: 10,
    padding: 12,
  },
  manualName: { flex: 1, fontSize: 14, color: c.accent, fontWeight: '600', textAlign: 'auto' },
  open: { fontSize: 16, color: c.accent },
  findButton: { borderWidth: 1, borderColor: c.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  findText: { color: c.accent, fontWeight: '700', fontSize: 14 },
  fix: { backgroundColor: c.okSoft, borderRadius: 10, padding: 12, gap: 2, borderWidth: 1, borderColor: c.okLine },
  fixTitle: { fontSize: 14, fontWeight: '700', color: c.okText, textAlign: 'auto' },
  fixText: { fontSize: 13, color: c.okText, textAlign: 'auto' },
  fixMeta: { fontSize: 12, color: c.text2, textAlign: 'auto' },
}));
