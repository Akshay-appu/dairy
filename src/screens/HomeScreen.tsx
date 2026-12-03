import React from 'react';
import { DimensionValue, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import { GridList } from '../components/GridList';
import { ListCard } from '../components/ListCard';
import { EmptyState } from '../components/EmptyState';
import { SectionTitle } from '../components/SectionTitle';
import { Stat } from '../components/Stat';
import { CropStageCalendar } from '../components/CropStageCalendar';
import { ReceiptVault } from '../components/ReceiptVault';
import { FarmerToolCard } from '../components/FarmerToolCard';
import { HomeVaaniCard } from '../components/HomeVaaniCard';
import { Copy, Language } from '../i18n/copy';
import { getSpeechLocale } from '../i18n/languageUtils';
import { Entry, FarmProfile } from '../db/schema';
import { shared } from '../styles/shared';
import { GREEN } from '../theme';
import { formatShortDate } from '../utils/format';

export function HomeScreen({
  t,
  language,
  lg,
  gridColumns,
  cardWidth,
  dateLabel,
  entries,
  plotsCount,
  cropsCount,
  workspaceName,
  workspaceId,
  db,
  ownerId,
  farmProfile,
  financeTotals,
  currentSeasonLabel,
  onAddPress,
  onDeleteEntry,
  onViewAll,
  onOpenExport,
  onOpenMarket,
  onOpenQuickBill,
  onOpenVoiceLog,
  onOpenVaani,
  onDataSaved,
}: {
  t: Copy;
  language: Language;
  lg: boolean;
  gridColumns: number;
  cardWidth: DimensionValue;
  dateLabel: string;
  entries: Entry[];
  plotsCount: number;
  cropsCount: number;
  workspaceName: string;
  workspaceId?: string;
  db?: SQLite.SQLiteDatabase | null;
  ownerId?: string | null;
  farmProfile?: FarmProfile | null;
  financeTotals: { totalIncome: number; totalExpenses: number; netBalance: number };
  currentSeasonLabel: string;
  onAddPress: () => void;
  onDeleteEntry: (id: number) => void;
  onViewAll: () => void;
  onOpenExport: () => void;
  onOpenMarket: () => void;
  onOpenQuickBill: () => void;
  onOpenVoiceLog?: () => void;
  onOpenVaani?: () => void;
  onDataSaved?: () => void;
}) {
  const locale = getSpeechLocale(language);

  return (
    <>
      {/* Sleek Interactive BS Vaani Live Card on Home Screen */}
      {onOpenVaani && (
        <HomeVaaniCard
          db={db ?? null}
          ownerId={ownerId ?? null}
          workspaceId={workspaceId || 'default'}
          onOpenFullVaani={onOpenVaani}
          onOpenMuddyHandsModal={onOpenVoiceLog}
          onDataSaved={onDataSaved}
        />
      )}

      <View style={[shared.welcome, lg && shared.welcomeLg]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E8F5E9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginRight: 4, flexShrink: 0 }}>
            <Ionicons name="business-outline" size={13} color="#2E7D32" />
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#2E7D32' }}>
              {workspaceName || t.defaultWorkspaceName}
            </Text>
          </View>
          <Text style={[shared.date, lg && shared.dateLg, { marginBottom: 0, flexShrink: 1 }]}>{dateLabel}</Text>
        </View>
        <Text style={[shared.greeting, lg && shared.greetingLg]}>{t.greeting}</Text>
        <Text style={[shared.intro, lg && shared.introLg]}>{t.intro}</Text>
        {onOpenVoiceLog ? (
          <TouchableOpacity
            onPress={onOpenVoiceLog}
            activeOpacity={0.85}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: '#1B5E20',
              borderRadius: 16,
              paddingVertical: 14,
              paddingHorizontal: 16,
              marginBottom: 10,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: 'rgba(255,255,255,0.2)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="mic" size={23} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }}>
                {t.muddyBtnTitle}
              </Text>
              <Text style={{ color: '#DCFCE7', fontSize: 12, marginTop: 2 }} numberOfLines={2}>
                {t.muddyBtnSub}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#DCFCE7" />
          </TouchableOpacity>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <TouchableOpacity
            style={[shared.primaryButton, lg && shared.primaryButtonLg, { flex: 1, minWidth: 150 }]}
            onPress={onOpenMarket}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
              <Ionicons name="storefront-outline" size={17} color="#FFFFFF" />
              <Text style={[shared.primaryButtonText, lg && shared.primaryButtonTextLg]}>{t.dailyMarket}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[shared.primaryButton, lg && shared.primaryButtonLg, { flex: 1, minWidth: 150, backgroundColor: '#14532D' }]}
            onPress={onOpenQuickBill}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
              <Ionicons name="qr-code-outline" size={17} color="#FFFFFF" />
              <Text style={[shared.primaryButtonText, lg && shared.primaryButtonTextLg]}>{t.quickBillBtn}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[shared.secondaryButton, { flex: 1, minWidth: 140 }]}
            onPress={onAddPress}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Ionicons name="add-circle-outline" size={16} color={GREEN} />
              <Text style={shared.secondaryButtonText}>{t.addActivity}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[shared.secondaryButton, { flex: 1, minWidth: 140 }]}
            onPress={onOpenExport}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Ionicons name="document-text-outline" size={16} color={GREEN} />
              <Text style={shared.secondaryButtonText}>{t.exportReportButton}</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <View style={shared.statsRow}>
        <Stat value={String(plotsCount)} label={t.plots} lg={lg} />
        <Stat value={String(cropsCount)} label={t.cropsTab} lg={lg} />
        <Stat value={currentSeasonLabel || '—'} label={t.season} lg={lg} />
      </View>

      <View style={[shared.statsRow, { marginTop: 12 }]}>
        <Stat value={`₹${financeTotals.totalIncome.toLocaleString('en-IN')}`} label={t.totalIncome} lg={lg} />
        <Stat value={`₹${financeTotals.totalExpenses.toLocaleString('en-IN')}`} label={t.totalExpenses} lg={lg} />
        <Stat value={`₹${financeTotals.netBalance.toLocaleString('en-IN')}`} label={t.netBalance} lg={lg} />
      </View>

      <SectionTitle title={t.recentActivities} action={t.viewAll} onPress={onViewAll} lg={lg} />
      {entries.length ? (
        <GridList
          items={entries.slice(0, 3)}
          gridColumns={gridColumns}
          cardWidth={cardWidth}
          renderItem={entry => (
            <ListCard
              icon={<Ionicons name="checkmark-circle-outline" size={20} color={GREEN} />}
              title={entry.title}
              meta={`${entry.category} · ${formatShortDate(entry.createdAt, locale)}`}
              note={entry.note}
              onDelete={() => onDeleteEntry(entry.id)}
              lg={lg}
            />
          )}
        />
      ) : (
        <EmptyState title={t.noActivities} detail={t.startDiary} lg={lg} />
      )}

      <CropStageCalendar
        db={db ?? null}
        workspaceId={workspaceId || 'default'}
        lg={lg}
        t={t}
        language={language}
      />

      <ReceiptVault
        db={db ?? null}
        workspaceId={workspaceId || 'default'}
        lg={lg}
        t={t}
        language={language}
      />

      <FarmerToolCard
        t={t}
        language={language}
        lg={lg}
        workspaceName={workspaceName}
        plotsCount={plotsCount}
        farmProfile={farmProfile}
      />
    </>
  );
}
