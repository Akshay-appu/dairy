import React, { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStopVoiceOnHide } from '../hooks/useVoiceInput';
import type { Copy } from '../i18n/copy';
import { GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatINR, parseAmount } from '../utils/format';
import { copyToClipboard } from '../utils/share';
import { VoiceTextInput } from './FormField';

type CalcMode = 'spray' | 'fertiliser';
type PlotUnit = 'acre' | 'gunta';
type DoseUnit = 'ml_per_l' | 'g_per_l' | 'ml_per_acre';

const TANK_PRESETS = [15, 16, 20] as const;
const FERT_PRESETS = [
  { key: 'urea', name: 'Urea', kgPerAcre: 50 },
  { key: 'dap', name: 'DAP', kgPerAcre: 50 },
  { key: 'mop', name: 'MOP', kgPerAcre: 25 },
  { key: 'npk', name: 'NPK 19:19:19', kgPerAcre: 25 },
] as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function TankMixCalculatorModal({
  visible,
  isMobile,
  t,
  onClose,
}: {
  visible: boolean;
  isMobile: boolean;
  t: Copy;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0
  );
  useStopVoiceOnHide(visible);

  const [mode, setMode] = useState<CalcMode>('spray');
  const [areaText, setAreaText] = useState('1');
  const [areaUnit, setAreaUnit] = useState<PlotUnit>('acre');
  const [toastMsg, setToastMsg] = useState('');

  // Spray Tank-Mix inputs
  const [tankSizeText, setTankSizeText] = useState('16');
  const [waterPerAcreText, setWaterPerAcreText] = useState('200');
  const [doseText, setDoseText] = useState('2');
  const [doseUnit, setDoseUnit] = useState<DoseUnit>('ml_per_l');
  const [productPriceText, setProductPriceText] = useState('');
  const [chemicalName, setChemicalName] = useState('');

  // Fertiliser inputs
  const [fertName, setFertName] = useState('Urea');
  const [kgPerAcreText, setKgPerAcreText] = useState('50');
  const [bagPriceText, setBagPriceText] = useState('');
  const [voiceStatus, setVoiceStatus] = useState<{
    isListening: boolean;
    listeningLabel: string;
    errorMessage: string | null;
  }>({ isListening: false, listeningLabel: '', errorMessage: null });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? '' : prev));
    }, 3000);
  }, []);

  const plotAcres = useMemo(() => {
    const val = Math.max(0, parseAmount(areaText) ?? 0);
    return areaUnit === 'gunta' ? val / 40 : val;
  }, [areaText, areaUnit]);

  const sprayResult = useMemo(() => {
    const tankSizeL = Math.max(0, parseAmount(tankSizeText) ?? 0);
    const waterPerAcre = Math.max(0, parseAmount(waterPerAcreText) ?? 0);
    const doseVal = Math.max(0, parseAmount(doseText) ?? 0);
    const pricePerBaseUnit = Math.max(0, parseAmount(productPriceText) ?? 0);

    const totalWaterL = round2(plotAcres * waterPerAcre);
    const totalTanks = tankSizeL > 0 ? round2(totalWaterL / tankSizeL) : 0;
    const isGrams = doseUnit === 'g_per_l';

    let dosePerTank = 0;
    let totalChemical = 0;
    if (doseUnit === 'ml_per_acre') {
      totalChemical = round2(doseVal * plotAcres);
      dosePerTank = totalTanks > 0 ? round2(totalChemical / totalTanks) : 0;
    } else {
      dosePerTank = round2(doseVal * tankSizeL);
      totalChemical = round2(doseVal * totalWaterL);
    }

    const estimatedCost =
      pricePerBaseUnit > 0 ? round2((totalChemical / 1000) * pricePerBaseUnit) : 0;

    return {
      tankSizeL,
      totalWaterL,
      totalTanks,
      dosePerTank,
      totalChemical,
      isGrams,
      estimatedCost,
      hasPrice: pricePerBaseUnit > 0,
    };
  }, [plotAcres, tankSizeText, waterPerAcreText, doseText, doseUnit, productPriceText]);

  const fertResult = useMemo(() => {
    const kgPerAcre = Math.max(0, parseAmount(kgPerAcreText) ?? 0);
    const bagPrice = Math.max(0, parseAmount(bagPriceText) ?? 0);
    const totalKg = round2(plotAcres * kgPerAcre);
    const totalBags = round2(totalKg / 50);
    const estimatedCost = bagPrice > 0 ? round2(totalBags * bagPrice) : 0;
    return {
      kgPerAcre,
      totalKg,
      totalBags,
      estimatedCost,
      hasPrice: bagPrice > 0,
    };
  }, [plotAcres, kgPerAcreText, bagPriceText]);

  function formatChemQty(amount: number, isGrams: boolean): string {
    const smallUnit = isGrams ? 'g' : 'ml';
    const bigUnit = isGrams ? 'kg' : 'L';
    if (amount >= 1000) {
      return `${round2(amount / 1000)} ${bigUnit} (${amount} ${smallUnit})`;
    }
    return `${amount} ${smallUnit}`;
  }

  function buildShareText(): string {
    const areaDisplay = `${areaText || '0'} ${
      areaUnit === 'gunta' ? t.cropOpUnitGunta : t.cropOpUnitAcre
    }`;
    if (mode === 'spray') {
      const smallUnit = sprayResult.isGrams ? 'g' : 'ml';
      const lines = [
        `*${t.tankCalcSprayMode}*`,
        chemicalName.trim() ? `${t.sprayChemicalLabel}: ${chemicalName.trim()}` : '',
        `${t.tankCalcPlotSizeLabel}: ${areaDisplay} (${round2(plotAcres)} ${t.cropOpUnitAcre})`,
        `${t.tankCalcTankSizeLabel}: ${sprayResult.tankSizeL} L`,
        `${t.tankCalcTotalWater}: ${sprayResult.totalWaterL} L`,
        `${t.tankCalcTotalTanks}: ${sprayResult.totalTanks}`,
        `${t.tankCalcDosePerTank}: ${sprayResult.dosePerTank} ${smallUnit}`,
        `${t.tankCalcTotalChemical}: ${formatChemQty(
          sprayResult.totalChemical,
          sprayResult.isGrams
        )}`,
        sprayResult.hasPrice
          ? `${t.tankCalcEstimatedCost}: ${formatINR(sprayResult.estimatedCost)}`
          : '',
        '',
        t.webReceiptPoweredBy,
      ];
      return lines.filter(Boolean).join('\n');
    }

    const lines = [
      `*${t.tankCalcFertMode}*`,
      fertName.trim() ? `${t.tankCalcFertNameLabel}: ${fertName.trim()}` : '',
      `${t.tankCalcPlotSizeLabel}: ${areaDisplay} (${round2(plotAcres)} ${t.cropOpUnitAcre})`,
      `${t.tankCalcRecKgPerAcre}: ${fertResult.kgPerAcre} kg/${t.cropOpUnitAcre}`,
      `${t.tankCalcTotalFertKg}: ${fertResult.totalKg} kg`,
      `${t.tankCalcBags50Kg}: ${fertResult.totalBags}`,
      fertResult.hasPrice
        ? `${t.tankCalcEstimatedCost}: ${formatINR(fertResult.estimatedCost)}`
        : '',
      '',
      t.webReceiptPoweredBy,
    ];
    return lines.filter(Boolean).join('\n');
  }

  async function handleCopyCalc() {
    const ok = await copyToClipboard(buildShareText());
    if (ok) showToast(t.tankCalcCopiedToast);
  }

  async function handleShareWhatsApp() {
    const text = buildShareText();
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    try {
      await Linking.openURL(url);
    } catch {
      const ok = await copyToClipboard(text);
      if (ok) showToast(t.tankCalcCopiedToast);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: topInset + 10 }]}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.headerIconBtn}
            accessibilityRole="button"
          >
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t.tankCalcTitle}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {t.tankCalcSubtitle}
            </Text>
          </View>
        </View>

        {toastMsg ? (
          <View style={styles.toastBar}>
            <Ionicons name="checkmark-circle" size={16} color={GREEN} />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        ) : null}

        {voiceStatus.isListening || voiceStatus.errorMessage ? (
          <View
            style={[
              styles.voiceBanner,
              voiceStatus.errorMessage ? styles.voiceBannerErr : styles.voiceBannerActive,
            ]}
          >
            <Ionicons
              name={voiceStatus.errorMessage ? 'alert-circle-outline' : 'mic'}
              size={16}
              color={voiceStatus.errorMessage ? '#991b1b' : GREEN}
            />
            <Text
              style={[
                styles.voiceBannerText,
                voiceStatus.errorMessage ? { color: '#991b1b' } : { color: GREEN },
              ]}
            >
              {voiceStatus.errorMessage || voiceStatus.listeningLabel}
            </Text>
          </View>
        ) : null}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Mode Switcher */}
          <View style={styles.modeRow}>
            <TouchableOpacity
              onPress={() => setMode('spray')}
              style={[styles.modeBtn, mode === 'spray' && styles.modeBtnActive]}
            >
              <Ionicons
                name="water-outline"
                size={16}
                color={mode === 'spray' ? '#fff' : GREEN}
              />
              <Text style={[styles.modeBtnText, mode === 'spray' && styles.modeBtnTextActive]}>
                {t.tankCalcSprayMode}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMode('fertiliser')}
              style={[styles.modeBtn, mode === 'fertiliser' && styles.modeBtnActive]}
            >
              <Ionicons
                name="leaf-outline"
                size={16}
                color={mode === 'fertiliser' ? '#fff' : GREEN}
              />
              <Text
                style={[styles.modeBtnText, mode === 'fertiliser' && styles.modeBtnTextActive]}
              >
                {t.tankCalcFertMode}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Shared Plot Size Input Card */}
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>{t.tankCalcPlotSizeLabel}</Text>
            <View style={[styles.areaInputRow, isMobile && styles.twoColRowStack]}>
              <VoiceTextInput
                value={areaText}
                onChangeText={setAreaText}
                numericMode="decimal"
                placeholder="1"
                onStatusChange={setVoiceStatus}
                containerStyle={{ flex: 1 }}
              />
              <View style={styles.unitToggle}>
                <TouchableOpacity
                  onPress={() => setAreaUnit('acre')}
                  style={[styles.unitBtn, areaUnit === 'acre' && styles.unitBtnActive]}
                >
                  <Text
                    style={[styles.unitBtnText, areaUnit === 'acre' && styles.unitBtnTextActive]}
                  >
                    {t.cropOpUnitAcre}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setAreaUnit('gunta')}
                  style={[styles.unitBtn, areaUnit === 'gunta' && styles.unitBtnActive]}
                >
                  <Text
                    style={[styles.unitBtnText, areaUnit === 'gunta' && styles.unitBtnTextActive]}
                  >
                    {t.cropOpUnitGunta}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            <Text style={styles.helperHint}>
              {t.tankCalcGuntaConversionHint} ({round2(plotAcres)} {t.cropOpUnitAcre})
            </Text>

            {mode === 'spray' ? (
              <>
                <Text style={styles.fieldLabel}>{t.tankCalcChemicalOptional}</Text>
                <VoiceTextInput
                  value={chemicalName}
                  onChangeText={setChemicalName}
                  placeholder={t.sprayChemicalPlaceholder}
                  onStatusChange={setVoiceStatus}
                />

                <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.tankCalcTankSizeLabel} (L)</Text>
                    <VoiceTextInput
                      value={tankSizeText}
                      onChangeText={setTankSizeText}
                      numericMode="decimal"
                      placeholder="16"
                      onStatusChange={setVoiceStatus}
                    />
                    <View style={styles.chipWrap}>
                      {TANK_PRESETS.map(size => (
                        <TouchableOpacity
                          key={size}
                          onPress={() => setTankSizeText(String(size))}
                          style={[
                            styles.quickChip,
                            Number(tankSizeText) === size && styles.quickChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.quickChipText,
                              Number(tankSizeText) === size && styles.quickChipTextActive,
                            ]}
                          >
                            {size} L
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.tankCalcWaterPerAcreLabel} (L)</Text>
                    <VoiceTextInput
                      value={waterPerAcreText}
                      onChangeText={setWaterPerAcreText}
                      numericMode="decimal"
                      placeholder="200"
                      onStatusChange={setVoiceStatus}
                    />
                  </View>
                </View>

                <Text style={styles.fieldLabel}>{t.tankCalcRecDoseLabel}</Text>
                <View style={[styles.doseRow, isMobile && styles.twoColRowStack]}>
                  <VoiceTextInput
                    value={doseText}
                    onChangeText={setDoseText}
                    numericMode="decimal"
                    placeholder="2"
                    onStatusChange={setVoiceStatus}
                    containerStyle={!isMobile ? { width: 165 } : undefined}
                  />
                  <View style={styles.doseUnitGroup}>
                    {(
                      [
                        { id: 'ml_per_l', label: 'ml/L' },
                        { id: 'g_per_l', label: 'g/L' },
                        { id: 'ml_per_acre', label: 'ml/acre' },
                      ] as const
                    ).map(opt => (
                      <TouchableOpacity
                        key={opt.id}
                        onPress={() => setDoseUnit(opt.id)}
                        style={[
                          styles.doseUnitBtn,
                          doseUnit === opt.id && styles.doseUnitBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.doseUnitText,
                            doseUnit === opt.id && styles.doseUnitTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <Text style={styles.fieldLabel}>
                  {doseUnit === 'g_per_l'
                    ? t.tankCalcPricePerKgOptional
                    : t.tankCalcPricePerLitreOptional}
                </Text>
                <VoiceTextInput
                  value={productPriceText}
                  onChangeText={setProductPriceText}
                  numericMode="decimal"
                  placeholder="850"
                  onStatusChange={setVoiceStatus}
                />
              </>
            ) : (
              <>
                <Text style={styles.fieldLabel}>{t.tankCalcFertNameLabel}</Text>
                <VoiceTextInput
                  value={fertName}
                  onChangeText={setFertName}
                  placeholder="Urea / DAP / MOP"
                  onStatusChange={setVoiceStatus}
                />
                <View style={styles.chipWrap}>
                  {FERT_PRESETS.map(p => (
                    <TouchableOpacity
                      key={p.key}
                      onPress={() => {
                        setFertName(p.name);
                        setKgPerAcreText(String(p.kgPerAcre));
                      }}
                      style={[
                        styles.quickChip,
                        fertName.trim().toLowerCase() === p.name.toLowerCase() &&
                          styles.quickChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          fertName.trim().toLowerCase() === p.name.toLowerCase() &&
                            styles.quickChipTextActive,
                        ]}
                      >
                        {p.name} ({p.kgPerAcre} kg)
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={[styles.twoColRow, isMobile && styles.twoColRowStack]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.tankCalcRecKgPerAcre}</Text>
                    <VoiceTextInput
                      value={kgPerAcreText}
                      onChangeText={setKgPerAcreText}
                      numericMode="decimal"
                      placeholder="50"
                      onStatusChange={setVoiceStatus}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t.tankCalcBagPriceOptional}</Text>
                    <VoiceTextInput
                      value={bagPriceText}
                      onChangeText={setBagPriceText}
                      numericMode="decimal"
                      placeholder="266"
                      onStatusChange={setVoiceStatus}
                    />
                  </View>
                </View>
              </>
            )}
          </View>

          {/* Live Results Hero Card */}
          <View style={styles.resultCard}>
            <View style={styles.resultHeaderRow}>
              <Ionicons name="calculator-outline" size={18} color={GREEN} />
              <Text style={styles.resultHeaderTitle}>{t.tankCalcResultsTitle}</Text>
            </View>

            {mode === 'spray' ? (
              <View style={styles.resultGrid}>
                <View style={[styles.resultBox, styles.resultBoxHighlight]}>
                  <Text style={styles.resultLbl}>{t.tankCalcDosePerTank}</Text>
                  <Text style={[styles.resultVal, { color: GREEN }]}>
                    {sprayResult.dosePerTank} {sprayResult.isGrams ? 'g' : 'ml'}
                  </Text>
                </View>
                <View style={styles.resultBox}>
                  <Text style={styles.resultLbl}>{t.tankCalcTotalTanks}</Text>
                  <Text style={styles.resultVal}>
                    {sprayResult.totalTanks} ({sprayResult.totalWaterL} L)
                  </Text>
                </View>
                <View style={styles.resultBox}>
                  <Text style={styles.resultLbl}>{t.tankCalcTotalChemical}</Text>
                  <Text style={styles.resultVal}>
                    {formatChemQty(sprayResult.totalChemical, sprayResult.isGrams)}
                  </Text>
                </View>
                <View style={[styles.resultBox, styles.resultBoxAmber]}>
                  <Text style={styles.resultLbl}>{t.tankCalcEstimatedCost}</Text>
                  <Text style={[styles.resultVal, { color: '#92400e' }]}>
                    {sprayResult.hasPrice ? formatINR(sprayResult.estimatedCost) : '—'}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.resultGrid}>
                <View style={[styles.resultBox, styles.resultBoxHighlight]}>
                  <Text style={styles.resultLbl}>{t.tankCalcTotalFertKg}</Text>
                  <Text style={[styles.resultVal, { color: GREEN }]}>{fertResult.totalKg} kg</Text>
                </View>
                <View style={styles.resultBox}>
                  <Text style={styles.resultLbl}>{t.tankCalcBags50Kg}</Text>
                  <Text style={styles.resultVal}>{fertResult.totalBags}</Text>
                </View>
                {fertResult.hasPrice ? (
                  <View style={[styles.resultBox, styles.resultBoxAmber]}>
                    <Text style={styles.resultLbl}>{t.tankCalcEstimatedCost}</Text>
                    <Text style={[styles.resultVal, { color: '#92400e' }]}>
                      {formatINR(fertResult.estimatedCost)}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}

            <View style={styles.shareRow}>
              <TouchableOpacity
                onPress={() => void handleCopyCalc()}
                style={styles.copyBtn}
              >
                <Ionicons name="copy-outline" size={15} color={GREEN} />
                <Text style={styles.copyBtnText}>{t.tankCalcCopyBtn}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void handleShareWhatsApp()}
                style={styles.waBtn}
              >
                <Ionicons name="logo-whatsapp" size={16} color="#fff" />
                <Text style={styles.waBtnText}>{t.tankCalcShareWaBtn}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    backgroundColor: GREEN,
    paddingHorizontal: 14,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1 },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  headerSubtitle: { color: '#dcfce7', fontSize: 12, marginTop: 2 },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIGHT_GREEN,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toastText: { color: GREEN, fontSize: 13, fontWeight: '700', flex: 1 },
  voiceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  voiceBannerActive: { backgroundColor: LIGHT_GREEN },
  voiceBannerErr: { backgroundColor: '#fee2e2' },
  voiceBannerText: { fontSize: 12, fontWeight: '600', flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, gap: 12 },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: '#edf5ee',
    borderWidth: 1,
    borderColor: '#d5e7d8',
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
  },
  modeBtnActive: { backgroundColor: GREEN },
  modeBtnText: { fontSize: 12, fontWeight: '800', color: GREEN },
  modeBtnTextActive: { color: '#fff' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
  helperHint: { fontSize: 11, color: MUTED, fontWeight: '600' },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: INK,
  },
  areaInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unitToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    overflow: 'hidden',
  },
  unitBtn: { paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#f8fafc' },
  unitBtnActive: { backgroundColor: GREEN },
  unitBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  unitBtnTextActive: { color: '#fff' },
  twoColRow: { flexDirection: 'row', gap: 10 },
  twoColRowStack: { flexDirection: 'column', gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  quickChipActive: { backgroundColor: LIGHT_GREEN, borderColor: GREEN },
  quickChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  quickChipTextActive: { color: GREEN, fontWeight: '700' },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  doseUnitGroup: { flexDirection: 'row', gap: 6, flex: 1 },
  doseUnitBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
  },
  doseUnitBtnActive: { backgroundColor: GREEN, borderColor: GREEN },
  doseUnitText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  doseUnitTextActive: { color: '#fff' },
  resultCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    gap: 12,
  },
  resultHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  resultHeaderTitle: { fontSize: 15, fontWeight: '800', color: INK },
  resultGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  resultBox: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 11,
  },
  resultBoxHighlight: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  resultBoxAmber: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  resultLbl: { fontSize: 11, fontWeight: '700', color: MUTED },
  resultVal: { fontSize: 16, fontWeight: '900', color: INK, marginTop: 3 },
  shareRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  copyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingVertical: 10,
    borderRadius: 10,
  },
  copyBtnText: { fontSize: 13, fontWeight: '800', color: GREEN },
  waBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GREEN,
    paddingVertical: 10,
    borderRadius: 10,
  },
  waBtnText: { fontSize: 13, fontWeight: '800', color: '#fff' },
});
