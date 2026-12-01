import React, { useState } from 'react';
import { DimensionValue, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SQLite from 'expo-sqlite';
import { PrimaryButton } from '../components/Buttons';
import { ChipRow } from '../components/ChipRow';
import { ColdStorageModal } from '../components/ColdStorageModal';
import { CropBreakEvenModal } from '../components/CropBreakEvenModal';
import { EmptyState } from '../components/EmptyState';
import { FormField } from '../components/FormField';
import { GridList } from '../components/GridList';
import { HarvestPrebookModal } from '../components/HarvestPrebookModal';
import { LabourRegisterModal } from '../components/LabourRegisterModal';
import { ListCard } from '../components/ListCard';
import { LivestockCalendarModal } from '../components/LivestockCalendarModal';
import { MandiPattiModal } from '../components/MandiPattiModal';
import { SafeHarvestPassportModal } from '../components/SafeHarvestPassportModal';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { SpraySafetyModal } from '../components/SpraySafetyModal';
import { TankMixCalculatorModal } from '../components/TankMixCalculatorModal';
import { Crop, FarmProfile, Plot } from '../db/schema';
import { Copy, Language } from '../i18n/copy';
import { areaUnitLabel, areaUnitLabels, areaUnits, seasonLabel } from '../i18n/vocab';
import type { GoogleDriveController } from '../services/googleDriveAuth';
import { CropFormModal, CropFormState } from './CropFormModal';
import { PlotFormModal, PlotFormState } from './PlotFormModal';
import { shared } from '../styles/shared';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { isValidDateString, parseAmount, todayDateString } from '../utils/format';

type FarmSection = 'profile' | 'plots' | 'crops';

type ProfileDraft = {
  farmName: string; farmerName: string; village: string; taluk: string; district: string; state: string;
  totalArea: string; areaUnit: string;
};

const EMPTY_PROFILE_DRAFT: ProfileDraft = {
  farmName: '', farmerName: '', village: '', taluk: '', district: '', state: '', totalArea: '', areaUnit: 'acres',
};

const EMPTY_PLOT: PlotFormState = { name: '', area: '', areaUnit: 'acres', notes: '' };
const EMPTY_CROP: CropFormState = { cropName: '', season: 'kharif', plotId: null, sowingDate: todayDateString(), expectedHarvestDate: '' };

export function FarmScreen({
  t, language, lg, isMobile, gridColumns, cardWidth,
  db, workspaceId, workspaceName, farmProfile, drive,
  profile, plots, crops, onDeletePlotConfirm, onDeleteCropConfirm, onOpenVoiceLog, onError,
}: {
  t: Copy;
  language: Language;
  lg: boolean;
  isMobile: boolean;
  gridColumns: number;
  cardWidth: DimensionValue;
  db: SQLite.SQLiteDatabase | null;
  workspaceId: string;
  workspaceName?: string;
  farmProfile?: FarmProfile | null;
  drive?: GoogleDriveController;
  profile: { profile: { farmName: string; farmerName: string; village: string; taluk?: string; district: string; state: string; totalArea: number | null; areaUnit: string } | null; loading: boolean; save: (input: ProfileDraftParsed) => Promise<void> };
  plots: { items: Plot[]; loading: boolean; add: (input: { name: string; area: number | null; areaUnit: string; notes: string }) => Promise<void>; update: (id: number, input: { name: string; area: number | null; areaUnit: string; notes: string }) => Promise<void> };
  crops: { items: Crop[]; loading: boolean; add: (input: { cropName: string; season: string; plotId: number | null; sowingDate: string; expectedHarvestDate: string | null }) => Promise<void>; update: (id: number, input: { cropName: string; season: string; plotId: number | null; sowingDate: string; expectedHarvestDate: string | null }) => Promise<void> };
  onDeletePlotConfirm: (plot: Plot) => void;
  onDeleteCropConfirm: (crop: Crop) => void;
  onOpenVoiceLog?: () => void;
  onError: (message: string) => void;
}) {
  const [section, setSection] = useState<FarmSection>('profile');
  const [showCropBreakEven, setShowCropBreakEven] = useState(false);
  const [showLabourRegister, setShowLabourRegister] = useState(false);
  const [showSpraySafety, setShowSpraySafety] = useState(false);
  const [showMandiPatti, setShowMandiPatti] = useState(false);
  const [showHarvestPrebook, setShowHarvestPrebook] = useState(false);
  const [showTankMixCalc, setShowTankMixCalc] = useState(false);
  const [showLivestockCal, setShowLivestockCal] = useState(false);
  const [showColdStorage, setShowColdStorage] = useState(false);
  const [showSafePassport, setShowSafePassport] = useState(false);

  // --- Profile ---
  // Seed the editable draft from the loaded record the moment it arrives,
  // without wiping the user's in-progress edits on every re-render. This is
  // React's documented "adjusting state during render" pattern rather than an
  // effect, since an effect-based sync would commit an extra render.
  //
  // `syncedProfile` starts at the sentinel `undefined` rather than
  // `profile.profile` itself: the profile load (in App.tsx) starts as soon as
  // the DB is ready, regardless of which tab is active, so by the time a user
  // navigates to this screen `profile.profile` is often already populated.
  // Seeding the baseline from that already-loaded value would make the first
  // render "already in sync" and permanently skip populating the draft.
  const [syncedProfile, setSyncedProfile] = useState<typeof profile.profile | undefined>(undefined);
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>(EMPTY_PROFILE_DRAFT);
  if (profile.profile !== syncedProfile) {
    setSyncedProfile(profile.profile);
    if (profile.profile) {
      setProfileDraft({
        farmName: profile.profile.farmName,
        farmerName: profile.profile.farmerName,
        village: profile.profile.village,
        taluk: profile.profile.taluk ?? '',
        district: profile.profile.district,
        state: profile.profile.state,
        totalArea: profile.profile.totalArea != null ? String(profile.profile.totalArea) : '',
        areaUnit: profile.profile.areaUnit,
      });
    } else {
      setProfileDraft(EMPTY_PROFILE_DRAFT);
    }
  }

  const saveProfile = async () => {
    try {
      await profile.save({
        farmName: profileDraft.farmName.trim(),
        farmerName: profileDraft.farmerName.trim(),
        village: profileDraft.village.trim(),
        taluk: profileDraft.taluk.trim(),
        district: profileDraft.district.trim(),
        state: profileDraft.state.trim(),
        totalArea: parseAmount(profileDraft.totalArea),
        areaUnit: profileDraft.areaUnit,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  // --- Plots ---
  const [plotModalVisible, setPlotModalVisible] = useState(false);
  const [editingPlotId, setEditingPlotId] = useState<number | null>(null);
  const [plotForm, setPlotForm] = useState<PlotFormState>(EMPTY_PLOT);
  const [plotNameError, setPlotNameError] = useState<string | undefined>();

  const openAddPlot = () => { setEditingPlotId(null); setPlotForm(EMPTY_PLOT); setPlotNameError(undefined); setPlotModalVisible(true); };
  const openEditPlot = (plot: Plot) => {
    setEditingPlotId(plot.id);
    setPlotForm({ name: plot.name, area: plot.area != null ? String(plot.area) : '', areaUnit: plot.areaUnit as PlotFormState['areaUnit'], notes: plot.notes });
    setPlotNameError(undefined);
    setPlotModalVisible(true);
  };
  const savePlot = async () => {
    const name = plotForm.name.trim();
    if (!name) { setPlotNameError(t.requiredField); return; }
    const input = { name, area: parseAmount(plotForm.area), areaUnit: plotForm.areaUnit, notes: plotForm.notes.trim() };
    try {
      if (editingPlotId === null) await plots.add(input); else await plots.update(editingPlotId, input);
      setPlotModalVisible(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  // --- Crops ---
  const [cropModalVisible, setCropModalVisible] = useState(false);
  const [editingCropId, setEditingCropId] = useState<number | null>(null);
  const [cropForm, setCropForm] = useState<CropFormState>(EMPTY_CROP);
  const [cropErrors, setCropErrors] = useState<{ cropName?: string; sowingDate?: string; expectedHarvestDate?: string }>({});

  const openAddCrop = () => { setEditingCropId(null); setCropForm({ ...EMPTY_CROP, sowingDate: todayDateString() }); setCropErrors({}); setCropModalVisible(true); };
  const openEditCrop = (crop: Crop) => {
    setEditingCropId(crop.id);
    setCropForm({
      cropName: crop.cropName, season: crop.season as CropFormState['season'], plotId: crop.plotId,
      sowingDate: crop.sowingDate, expectedHarvestDate: crop.expectedHarvestDate ?? '',
    });
    setCropErrors({});
    setCropModalVisible(true);
  };
  const saveCrop = async () => {
    const cropName = cropForm.cropName.trim();
    const errors: typeof cropErrors = {};
    if (!cropName) errors.cropName = t.requiredField;
    if (!isValidDateString(cropForm.sowingDate)) errors.sowingDate = t.invalidDate;
    if (cropForm.expectedHarvestDate && !isValidDateString(cropForm.expectedHarvestDate)) errors.expectedHarvestDate = t.invalidDate;
    if (Object.keys(errors).length) { setCropErrors(errors); return; }
    const input = {
      cropName, season: cropForm.season, plotId: cropForm.plotId, sowingDate: cropForm.sowingDate,
      expectedHarvestDate: cropForm.expectedHarvestDate || null,
    };
    try {
      if (editingCropId === null) await crops.add(input); else await crops.update(editingCropId, input);
      setCropModalVisible(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <Text style={[shared.pageTitle, lg && shared.pageTitleLg]}>{t.myFarm}</Text>

      <View style={opsStyles.card}>
        <View style={opsStyles.cardHeader}>
          <Ionicons name="construct-outline" size={16} color={GREEN} />
          <Text style={opsStyles.cardTitle}>{t.farmOpsSectionTitle}</Text>
        </View>
        <View style={[opsStyles.btnGrid, isMobile && opsStyles.btnGridMobile]}>
          {onOpenVoiceLog ? (
            <TouchableOpacity
              style={[opsStyles.opBtn, { backgroundColor: '#f0fdf4', borderColor: '#86efac' }]}
              onPress={onOpenVoiceLog}
              activeOpacity={0.85}
            >
              <View style={[opsStyles.opIconWrap, { backgroundColor: GREEN }]}>
                <Ionicons name="mic" size={20} color="#fff" />
              </View>
              <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
                {t.muddyBtnTitle}
              </Text>
              <Text style={opsStyles.opBtnSub} numberOfLines={1}>
                {t.muddyBtnSubShort}
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowCropBreakEven(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: LIGHT_GREEN }]}>
              <Ionicons name="calculator-outline" size={20} color={GREEN} />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.cropOpBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.cropOpBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowLabourRegister(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#fef3c7' }]}>
              <Ionicons name="people-outline" size={20} color="#b45309" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.labourBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.labourBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowSpraySafety(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#fee2e2' }]}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#dc2626" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.sprayBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.sprayBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowMandiPatti(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#dbeafe' }]}>
              <Ionicons name="document-text-outline" size={20} color="#1d4ed8" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.pattiBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.pattiBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowHarvestPrebook(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#ecfdf5' }]}>
              <Ionicons name="megaphone-outline" size={20} color="#047857" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.prebookBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.prebookBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowTankMixCalc(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#f3e8ff' }]}>
              <Ionicons name="flask-outline" size={20} color="#7e22ce" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.tankCalcBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.tankCalcBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowLivestockCal(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#ffedd5' }]}>
              <Ionicons name="paw-outline" size={20} color="#c2410c" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.livestockBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.livestockBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowColdStorage(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#e0f2fe' }]}>
              <Ionicons name="snow-outline" size={20} color="#0369a1" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.storageBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.storageBtnSub}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={opsStyles.opBtn}
            onPress={() => setShowSafePassport(true)}
            activeOpacity={0.85}
          >
            <View style={[opsStyles.opIconWrap, { backgroundColor: '#dcfce7' }]}>
              <Ionicons name="qr-code-outline" size={20} color="#15803d" />
            </View>
            <Text style={opsStyles.opBtnTitle} numberOfLines={2}>
              {t.passportBtnTitle}
            </Text>
            <Text style={opsStyles.opBtnSub} numberOfLines={1}>
              {t.passportBtnSub}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <SegmentedTabs
        options={[
          { key: 'profile', label: t.profileTab },
          { key: 'plots', label: t.plotsTab },
          { key: 'crops', label: t.cropsTab },
        ]}
        value={section}
        onChange={setSection}
      />

      {section === 'profile' && (
        <>
          <Text style={shared.pageSubtitle}>{t.profileIntro}</Text>
          <FormField label={t.farmName} value={profileDraft.farmName} onChangeText={v => setProfileDraft({ ...profileDraft, farmName: v })} placeholder={t.farmNamePlaceholder} language={language} />
          <FormField label={t.farmerName} value={profileDraft.farmerName} onChangeText={v => setProfileDraft({ ...profileDraft, farmerName: v })} placeholder={t.farmerNamePlaceholder} language={language} />
          <FormField label={t.village} value={profileDraft.village} onChangeText={v => setProfileDraft({ ...profileDraft, village: v })} placeholder={t.villagePlaceholder} language={language} />
          <FormField label={t.taluk} value={profileDraft.taluk} onChangeText={v => setProfileDraft({ ...profileDraft, taluk: v })} placeholder={t.talukPlaceholder} language={language} />
          <FormField label={t.district} value={profileDraft.district} onChangeText={v => setProfileDraft({ ...profileDraft, district: v })} placeholder={t.districtPlaceholder} language={language} />
          <FormField label={t.stateField} value={profileDraft.state} onChangeText={v => setProfileDraft({ ...profileDraft, state: v })} placeholder={t.statePlaceholder} language={language} />
          <FormField label={t.totalArea} value={profileDraft.totalArea} onChangeText={v => setProfileDraft({ ...profileDraft, totalArea: v })} placeholder="e.g. 5" keyboardType="decimal-pad" />
          <Text style={shared.fieldLabel}>{t.unit}</Text>
          <ChipRow
            options={areaUnits.map(u => areaUnitLabels[language][u])}
            value={areaUnitLabel(language, profileDraft.areaUnit)}
            onChange={label => {
              const unit = areaUnits.find(u => areaUnitLabels[language][u] === label) ?? profileDraft.areaUnit;
              setProfileDraft({ ...profileDraft, areaUnit: unit });
            }}
          />
          <PrimaryButton label={t.save} onPress={saveProfile} />
        </>
      )}

      {section === 'plots' && (
        <>
          <PrimaryButton label={`＋ ${t.addPlot}`} onPress={openAddPlot} />
          {plots.items.length ? (
            <GridList
              items={plots.items}
              gridColumns={gridColumns}
              cardWidth={cardWidth}
              renderItem={plot => (
                <ListCard
                  icon={<Ionicons name="map-outline" size={20} color={GREEN} />}
                  title={plot.name}
                  meta={plot.area != null ? `${plot.area} ${areaUnitLabel(language, plot.areaUnit)}` : areaUnitLabel(language, plot.areaUnit)}
                  note={plot.notes}
                  onPress={() => openEditPlot(plot)}
                  onDelete={() => onDeletePlotConfirm(plot)}
                  lg={lg}
                />
              )}
            />
          ) : <EmptyState title={t.noPlotsYet} detail={t.addFirstPlot} lg={lg} />}
        </>
      )}

      {section === 'crops' && (
        <>
          <PrimaryButton label={`＋ ${t.addCrop}`} onPress={openAddCrop} />
          {crops.items.length ? (
            <GridList
              items={crops.items}
              gridColumns={gridColumns}
              cardWidth={cardWidth}
              renderItem={crop => (
                <ListCard
                  icon={<Ionicons name="leaf-outline" size={20} color={GREEN} />}
                  title={crop.cropName}
                  meta={`${seasonLabel(language, crop.season)} · ${plots.items.find(p => p.id === crop.plotId)?.name ?? t.noPlotLinked}`}
                  note={crop.expectedHarvestDate ? `${t.expectedHarvestDate}: ${crop.expectedHarvestDate}` : undefined}
                  onPress={() => openEditCrop(crop)}
                  onDelete={() => onDeleteCropConfirm(crop)}
                  lg={lg}
                />
              )}
            />
          ) : <EmptyState title={t.noCropsYet} detail={t.addFirstCrop} lg={lg} />}
        </>
      )}

      <PlotFormModal
        visible={plotModalVisible}
        isMobile={isMobile}
        isEdit={editingPlotId !== null}
        t={t}
        language={language}
        state={plotForm}
        onChange={setPlotForm}
        onSave={savePlot}
        onClose={() => setPlotModalVisible(false)}
        nameError={plotNameError}
      />
      <CropFormModal
        visible={cropModalVisible}
        isMobile={isMobile}
        isEdit={editingCropId !== null}
        t={t}
        language={language}
        state={cropForm}
        plots={plots.items}
        onChange={setCropForm}
        onSave={saveCrop}
        onClose={() => setCropModalVisible(false)}
        errors={cropErrors}
      />
      <CropBreakEvenModal
        visible={showCropBreakEven}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        crops={crops.items}
        t={t}
        language={language}
        onClose={() => setShowCropBreakEven(false)}
        onError={onError}
      />
      <LabourRegisterModal
        visible={showLabourRegister}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        t={t}
        language={language}
        onClose={() => setShowLabourRegister(false)}
        onError={onError}
      />
      <SpraySafetyModal
        visible={showSpraySafety}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        crops={crops.items}
        plots={plots.items}
        t={t}
        language={language}
        onClose={() => setShowSpraySafety(false)}
        onError={onError}
      />
      <MandiPattiModal
        visible={showMandiPatti}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        crops={crops.items}
        drive={drive}
        t={t}
        language={language}
        onClose={() => setShowMandiPatti(false)}
        onError={onError}
      />
      <HarvestPrebookModal
        visible={showHarvestPrebook}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        crops={crops.items}
        t={t}
        language={language}
        onClose={() => setShowHarvestPrebook(false)}
        onError={onError}
      />
      <TankMixCalculatorModal
        visible={showTankMixCalc}
        isMobile={isMobile}
        t={t}
        onClose={() => setShowTankMixCalc(false)}
      />
      <LivestockCalendarModal
        visible={showLivestockCal}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        t={t}
        language={language}
        onClose={() => setShowLivestockCal(false)}
        onError={onError}
      />
      <ColdStorageModal
        visible={showColdStorage}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        crops={crops.items}
        t={t}
        language={language}
        onClose={() => setShowColdStorage(false)}
        onError={onError}
      />
      <SafeHarvestPassportModal
        visible={showSafePassport}
        isMobile={isMobile}
        db={db}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        farmProfile={farmProfile}
        crops={crops.items}
        t={t}
        language={language}
        onClose={() => setShowSafePassport(false)}
        onError={onError}
      />
    </>
  );
}

const opsStyles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: INK },
  btnGrid: { flexDirection: 'row', gap: 10 },
  btnGridMobile: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opBtn: {
    flex: 1,
    minWidth: 96,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  opIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  opBtnTitle: { fontSize: 12, fontWeight: '800', color: INK },
  opBtnSub: { fontSize: 11, color: MUTED },
});

type ProfileDraftParsed = {
  farmName: string; farmerName: string; village: string; taluk: string; district: string; state: string;
  totalArea: number | null; areaUnit: string;
};
