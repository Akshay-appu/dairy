import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VoiceTextInput } from '../components/FormField';
import type { Copy } from '../i18n/copy';
import {
  getMandiAlarmTime,
  isDailyReminderEnabled,
  isMandiAlarmEnabled,
  isMorningWeatherAlertEnabled,
  openNotificationAlarmSettings,
  previewFarmAlarmTone,
  setDailyReminderEnabled,
  setMandiAlarm,
  setMorningWeatherAlertEnabled,
} from '../services/notifications';
import { DANGER, GREEN, INK, LIGHT_GREEN, MUTED } from '../theme';
import { formatDisplayTime12h, isValidTimeHHMM } from '../utils/format';

const MANDI_ALARM_PRESETS = [
  { hour: 2, minute: 30, hhmm: '02:30' },
  { hour: 3, minute: 0, hhmm: '03:00' },
  { hour: 3, minute: 30, hhmm: '03:30' },
  { hour: 4, minute: 0, hhmm: '04:00' },
  { hour: 5, minute: 0, hhmm: '05:00' },
];

export function NotificationsSection({ t }: { t: Copy }) {
  const [dailyReminder, setDailyReminder] = useState(false);
  const [morningWeatherAlert, setMorningWeatherAlert] = useState(false);
  const [mandiAlarmEnabled, setMandiAlarmEnabled] = useState(false);
  const [mandiAlarmHour, setMandiAlarmHour] = useState(3);
  const [mandiAlarmMinute, setMandiAlarmMinute] = useState(0);
  const [mandiCustomTime, setMandiCustomTime] = useState('03:00');
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [notifStatusError, setNotifStatusError] = useState(false);
  const [previewingTone, setPreviewingTone] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [dailyEnabled, morningEnabled, mandiEnabled, mandiTime] = await Promise.all([
        isDailyReminderEnabled(),
        isMorningWeatherAlertEnabled(),
        isMandiAlarmEnabled(),
        getMandiAlarmTime(),
      ]);
      if (alive) {
        setDailyReminder(dailyEnabled);
        setMorningWeatherAlert(morningEnabled);
        setMandiAlarmEnabled(mandiEnabled);
        setMandiAlarmHour(mandiTime.hour);
        setMandiAlarmMinute(mandiTime.minute);
        const hhmm = `${String(mandiTime.hour).padStart(2, '0')}:${String(mandiTime.minute).padStart(2, '0')}`;
        setMandiCustomTime(hhmm);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const handleToggleDailyReminder = async (value: boolean) => {
    setDailyReminder(value);
    setNotifStatus(null);
    setNotifStatusError(false);
    const success = await setDailyReminderEnabled(
      value,
      t.dailyReminderNotifTitle,
      t.dailyReminderNotifBody
    );
    if (!success && value) {
      setDailyReminder(false);
      setNotifStatus(t.notificationPermissionDenied);
      setNotifStatusError(true);
    }
  };

  const handleToggleMorningWeatherAlert = async (value: boolean) => {
    setMorningWeatherAlert(value);
    setNotifStatus(null);
    setNotifStatusError(false);
    const success = await setMorningWeatherAlertEnabled(
      value,
      t.morningWeatherAlertNotifTitle,
      t.morningWeatherAlertNotifBody
    );
    if (!success && value) {
      setMorningWeatherAlert(false);
      setNotifStatus(t.notificationPermissionDenied);
      setNotifStatusError(true);
    }
  };

  const applyMandiAlarm = async (nextEnabled: boolean, nextHour: number, nextMinute: number) => {
    const hhmm = `${String(nextHour).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`;
    setMandiAlarmEnabled(nextEnabled);
    setMandiAlarmHour(nextHour);
    setMandiAlarmMinute(nextMinute);
    setMandiCustomTime(hhmm);
    setNotifStatus(null);
    setNotifStatusError(false);

    const success = await setMandiAlarm(
      nextEnabled,
      nextHour,
      nextMinute,
      t.mandiAlarmNotifTitle,
      t.mandiAlarmNotifBody
    );
    if (!success && nextEnabled) {
      setMandiAlarmEnabled(false);
      setNotifStatus(t.notificationPermissionDenied);
      setNotifStatusError(true);
    } else if (nextEnabled) {
      setNotifStatus(
        t.mandiAlarmScheduledNote.replace('{time}', formatDisplayTime12h(hhmm))
      );
      setNotifStatusError(false);
    }
  };

  const handleToggleMandiAlarm = (value: boolean) => {
    void applyMandiAlarm(value, mandiAlarmHour, mandiAlarmMinute);
  };

  const handleSelectMandiPreset = (hour: number, minute: number) => {
    void applyMandiAlarm(mandiAlarmEnabled, hour, minute);
  };

  const handleApplyCustomMandiTime = () => {
    const clean = mandiCustomTime.trim();
    if (!isValidTimeHHMM(clean)) {
      setNotifStatus(t.invalidTime);
      setNotifStatusError(true);
      return;
    }
    const [hStr, mStr] = clean.split(':');
    void applyMandiAlarm(mandiAlarmEnabled, Number(hStr), Number(mStr));
  };

  const handleChooseAlarmTone = async () => {
    setNotifStatus(null);
    setNotifStatusError(false);
    await openNotificationAlarmSettings();
  };

  const handlePreviewAlarmTone = async () => {
    setPreviewingTone(true);
    setNotifStatus(null);
    setNotifStatusError(false);
    try {
      const ok = await previewFarmAlarmTone(
        t.alarmTonePreviewTitle,
        t.alarmTonePreviewBody
      );
      if (ok) {
        setNotifStatus(t.alarmTonePreviewing);
        setNotifStatusError(false);
      } else {
        setNotifStatus(t.notificationPermissionDenied);
        setNotifStatusError(true);
      }
    } finally {
      setPreviewingTone(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.headerIconContainer}>
          <Ionicons name="notifications-outline" size={22} color={GREEN} />
        </View>
        <View style={styles.headerTextWrap}>
          <Text style={styles.cardTitle}>{t.notificationsTitle}</Text>
          <Text style={styles.cardSubtitle}>{t.notificationsSubtitle}</Text>
        </View>
      </View>

      {/* Daily 7:00 PM Diary Reminder Toggle */}
      <View style={styles.reminderRow}>
        <View style={styles.reminderTextWrap}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="alarm-outline" size={18} color={GREEN} />
            <Text style={styles.reminderTitle}>{t.dailyReminder}</Text>
          </View>
          <Text style={styles.reminderSubtitle}>{t.dailyReminderSubtitle}</Text>
        </View>
        <Switch
          value={dailyReminder}
          onValueChange={val => void handleToggleDailyReminder(val)}
          trackColor={{ false: '#CBD5E1', true: '#81C784' }}
          thumbColor={dailyReminder ? GREEN : '#F1F5F9'}
        />
      </View>

      {/* Alarm Tone Picker & Preview Banner */}
      <View style={styles.alarmToneBanner}>
        <View style={styles.alarmToneHeader}>
          <Ionicons name="musical-notes-outline" size={18} color={GREEN} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.alarmToneTitle}>{t.alarmToneTitle}</Text>
            <Text style={styles.alarmToneSubtitle}>{t.alarmToneSubtitle}</Text>
          </View>
        </View>
        <View style={styles.alarmToneBtnRow}>
          <TouchableOpacity
            style={styles.chooseToneBtn}
            onPress={() => void handleChooseAlarmTone()}
            activeOpacity={0.85}
          >
            <Ionicons name="settings-outline" size={15} color="#FFFFFF" />
            <Text style={styles.chooseToneBtnText}>{t.chooseAlarmTone}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.previewToneBtn, previewingTone && styles.btnDisabled]}
            onPress={() => void handlePreviewAlarmTone()}
            disabled={previewingTone}
            activeOpacity={0.85}
          >
            <Ionicons name="volume-high-outline" size={15} color={GREEN} />
            <Text style={styles.previewToneBtnText}>{t.previewAlarmTone}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.alarmTroubleshootText}>{t.alarmTroubleshootHint}</Text>
      </View>

      <View style={styles.divider} />

      {/* Morning Weather & Spray Alert (6:30 AM) Toggle */}
      <View style={styles.reminderRow}>
        <View style={styles.reminderTextWrap}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="sunny-outline" size={18} color={GREEN} />
            <Text style={styles.reminderTitle}>{t.morningWeatherAlert}</Text>
          </View>
          <Text style={styles.reminderSubtitle}>{t.morningWeatherAlertSubtitle}</Text>
        </View>
        <Switch
          value={morningWeatherAlert}
          onValueChange={val => void handleToggleMorningWeatherAlert(val)}
          trackColor={{ false: '#CBD5E1', true: '#81C784' }}
          thumbColor={morningWeatherAlert ? GREEN : '#F1F5F9'}
        />
      </View>

      <View style={styles.divider} />

      {/* Configurable Mandi Morning Wake-Up Alarm */}
      <View style={styles.reminderRow}>
        <View style={styles.reminderTextWrap}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="storefront-outline" size={18} color={GREEN} />
            <Text style={styles.reminderTitle}>{t.mandiAlarmTitle}</Text>
          </View>
          <Text style={styles.reminderSubtitle}>{t.mandiAlarmSubtitle}</Text>
        </View>
        <Switch
          value={mandiAlarmEnabled}
          onValueChange={handleToggleMandiAlarm}
          trackColor={{ false: '#CBD5E1', true: '#81C784' }}
          thumbColor={mandiAlarmEnabled ? GREEN : '#F1F5F9'}
        />
      </View>

      <View style={styles.mandiAlarmBox}>
        <Text style={styles.mandiAlarmTimeLabel}>
          {t.mandiAlarmTimeLabel}:{' '}
          <Text style={{ color: GREEN }}>
            {formatDisplayTime12h(
              `${String(mandiAlarmHour).padStart(2, '0')}:${String(mandiAlarmMinute).padStart(2, '0')}`
            )}
          </Text>
        </Text>
        <View style={styles.mandiPresetRow}>
          {MANDI_ALARM_PRESETS.map(preset => {
            const active = mandiAlarmHour === preset.hour && mandiAlarmMinute === preset.minute;
            return (
              <TouchableOpacity
                key={preset.hhmm}
                onPress={() => handleSelectMandiPreset(preset.hour, preset.minute)}
                style={[styles.mandiPresetChip, active && styles.mandiPresetChipActive]}
              >
                <Text style={[styles.mandiPresetText, active && styles.mandiPresetTextActive]}>
                  {formatDisplayTime12h(preset.hhmm)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.mandiCustomRow}>
          <VoiceTextInput
            value={mandiCustomTime}
            onChangeText={setMandiCustomTime}
            placeholder={t.mandiAlarmCustomTimePlaceholder}
            placeholderTextColor="#94A3B8"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            containerStyle={{ flex: 1, backgroundColor: '#FFFFFF', borderColor: '#D5E2D8', borderRadius: 10 }}
          />
          <TouchableOpacity onPress={handleApplyCustomMandiTime} style={styles.mandiSetBtn}>
            <Text style={styles.mandiSetBtnText}>{t.mandiAlarmSetTimeBtn}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Crop Stage Milestone Morning Alerts Info */}
      <View style={styles.milestoneNoticeRow}>
        <Ionicons name="calendar-outline" size={18} color={GREEN} style={{ marginRight: 8, marginTop: 2 }} />
        <Text style={styles.milestoneNoticeText}>{t.cropMilestonesActive}</Text>
      </View>

      {notifStatus ? (
        <View style={styles.notifStatusWrap}>
          <Text style={[styles.notifStatusText, { color: notifStatusError ? DANGER : GREEN }]}>
            {notifStatus}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: LIGHT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: INK,
  },
  cardSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
    lineHeight: 16,
    flexWrap: 'wrap',
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  reminderTextWrap: {
    flex: 1,
    marginRight: 12,
  },
  reminderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: INK,
  },
  reminderSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 3,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  milestoneNoticeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  milestoneNoticeText: {
    fontSize: 12,
    color: MUTED,
    lineHeight: 17,
    flex: 1,
    flexWrap: 'wrap',
  },
  alarmToneBanner: {
    backgroundColor: LIGHT_GREEN,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  alarmToneHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  alarmToneTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1B5E20',
  },
  alarmToneSubtitle: {
    fontSize: 12,
    color: '#2E7D32',
    marginTop: 2,
    lineHeight: 16,
  },
  alarmToneBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  chooseToneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  chooseToneBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  previewToneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A5D6A7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  previewToneBtnText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: '700',
  },
  alarmTroubleshootText: {
    fontSize: 11,
    color: '#3B5C45',
    marginTop: 8,
    lineHeight: 16,
  },
  notifStatusWrap: {
    marginTop: 10,
  },
  notifStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: GREEN,
    flexWrap: 'wrap',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  mandiAlarmBox: {
    backgroundColor: '#F8FAF8',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE8DE',
    padding: 10,
    marginTop: 8,
    gap: 8,
  },
  mandiAlarmTimeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: INK,
  },
  mandiPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  mandiPresetChip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  mandiPresetChipActive: {
    borderColor: GREEN,
    backgroundColor: LIGHT_GREEN,
  },
  mandiPresetText: {
    fontSize: 11,
    fontWeight: '700',
    color: MUTED,
  },
  mandiPresetTextActive: {
    color: GREEN,
  },
  mandiCustomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mandiCustomInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: '600',
    color: INK,
  },
  mandiSetBtn: {
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  mandiSetBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
