import React, { useState } from 'react';
import { DimensionValue, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import { EmptyState } from '../components/EmptyState';
import { GridList } from '../components/GridList';
import { ListCard } from '../components/ListCard';
import { PrimaryButton } from '../components/Buttons';
import { SpraySafetyModal } from '../components/SpraySafetyModal';
import { Crop, Entry, FarmProfile, Plot } from '../db/schema';
import { Copy, Language } from '../i18n/copy';
import { useActiveLanguage } from '../i18n/LanguageContext';
import { shared } from '../styles/shared';
import { GREEN, INK } from '../theme';
import { formatShortDate } from '../utils/format';

export function DiaryScreen({
  t,
  language,
  lg,
  isMobile = true,
  gridColumns,
  cardWidth,
  db = null,
  workspaceId = 'default',
  workspaceName,
  farmProfile,
  crops,
  plots,
  entries,
  onAddPress,
  onEditEntry,
  onDeleteEntry,
  onError,
}: {
  t: Copy;
  language?: Language;
  lg: boolean;
  isMobile?: boolean;
  gridColumns: number;
  cardWidth: DimensionValue;
  db?: SQLite.SQLiteDatabase | null;
  workspaceId?: string;
  workspaceName?: string;
  farmProfile?: FarmProfile | null;
  crops?: Crop[];
  plots?: Plot[];
  entries: Entry[];
  onAddPress: () => void;
  onEditEntry?: (entry: Entry) => void;
  onDeleteEntry: (id: number) => void;
  onError?: (message: string) => void;
}) {
  const { language: activeLanguage } = useActiveLanguage();
  const effectiveLanguage = language ?? activeLanguage;
  const locale = effectiveLanguage === 'kn' ? 'kn-IN' : effectiveLanguage === 'hi' ? 'hi-IN' : 'en-IN';
  const [showSpraySafety, setShowSpraySafety] = useState(false);

  return (
    <>
      <Text style={[shared.pageTitle, lg && shared.pageTitleLg]}>{t.diary}</Text>
      <Text style={[shared.pageSubtitle, lg && shared.pageSubtitleLg]}>{t.diarySubtitle}</Text>
      <View style={styles.actionsRow}>
        <View style={{ flex: 1 }}>
          <PrimaryButton label={`＋ ${t.addActivity}`} onPress={onAddPress} lg={lg} />
        </View>
        {db ? (
          <TouchableOpacity
            style={styles.sprayActionBtn}
            onPress={() => setShowSpraySafety(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="shield-checkmark-outline" size={18} color="#dc2626" />
            <Text style={styles.sprayActionText}>{t.sprayBtnTitle}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {entries.length ? (
        <GridList
          items={entries}
          gridColumns={gridColumns}
          cardWidth={cardWidth}
          renderItem={entry => (
            <ListCard
              icon={<Ionicons name="journal-outline" size={20} color={GREEN} />}
              title={entry.title}
              meta={`${entry.category} · ${formatShortDate(entry.createdAt, locale)}`}
              note={entry.note}
              onPress={onEditEntry ? () => onEditEntry(entry) : undefined}
              onDelete={() => onDeleteEntry(entry.id)}
              lg={lg}
            />
          )}
        />
      ) : (
        <EmptyState title={t.noActivities} detail={t.startDiary} lg={lg} />
      )}
      {db ? (
        <SpraySafetyModal
          visible={showSpraySafety}
          isMobile={isMobile}
          db={db}
          workspaceId={workspaceId}
          workspaceName={workspaceName}
          farmProfile={farmProfile}
          crops={crops}
          plots={plots}
          t={t}
          language={effectiveLanguage}
          onClose={() => setShowSpraySafety(false)}
          onError={msg => onError?.(msg)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  sprayActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 12,
  },
  sprayActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: INK,
  },
});
