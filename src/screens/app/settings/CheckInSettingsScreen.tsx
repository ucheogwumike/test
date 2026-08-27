import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Switch,
  ActivityIndicator, Modal, Pressable, StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchCheckinTimers, addCheckinTimer, updateCheckinTimer, removeCheckinTimer,
} from '../../../store/slices/checkinSlice';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';
import type { CheckinTimer, CheckinRoutine, CheckinPriority } from '../../../types/api';

const MAX_ACTIVE = 6;

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
// Matches the backend's 12-hour-label contract exactly (no minutes) — one
// chip per valid value, in natural clock order.
const TIME_OPTIONS = [...HOURS_12.map(h => `${h} AM`), ...HOURS_12.map(h => `${h} PM`)];

const ROUTINES: { key: CheckinRoutine; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
];

const PRIORITIES: { key: CheckinPriority; label: string; color: string }[] = [
  { key: 'Urgent', label: 'Urgent', color: '#FF6464' },
  { key: 'Important', label: 'Important', color: '#E7B34B' },
  { key: 'Mild', label: 'Mild', color: '#63A6E8' },
];

function priorityColor(p: CheckinPriority) {
  return PRIORITIES.find(x => x.key === p)?.color ?? '#63A6E8';
}

const ROUTINE_LABEL: Record<CheckinRoutine, string> = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

export default function CheckInSettingsScreen({ goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const { timers, isLoading, saving } = useAppSelector(s => s.checkin);

  useEffect(() => { dispatch(fetchCheckinTimers()); }, [dispatch]);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));
  const showError = (title: string, message: string) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK' }] });

  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<CheckinTimer | null>(null);
  const [formTime, setFormTime] = useState<string | null>(null);
  const [formRoutine, setFormRoutine] = useState<CheckinRoutine>('daily');
  const [formPriority, setFormPriority] = useState<CheckinPriority>('Important');

  const activeCount = timers.filter(t => t.status !== 'cancelled' && t.status !== 'deleted').length;
  const atCap = activeCount >= MAX_ACTIVE;

  const openAdd = () => {
    setEditing(null);
    setFormTime(null);
    setFormRoutine('daily');
    setFormPriority('Important');
    setFormVisible(true);
  };

  const openEdit = (timer: CheckinTimer) => {
    setEditing(timer);
    setFormTime(timer.time);
    setFormRoutine(timer.routine);
    setFormPriority(timer.priority);
    setFormVisible(true);
  };

  const closeForm = () => { if (!saving) setFormVisible(false); };

  const save = async () => {
    if (!formTime) return;
    const res = editing
      ? await dispatch(updateCheckinTimer({
          timer_id: editing.timer_id, time: formTime, routine: formRoutine, priority: formPriority,
        }))
      : await dispatch(addCheckinTimer({ time: formTime, routine: formRoutine, priority: formPriority }));

    if ((res as any).meta?.requestStatus === 'rejected') {
      showError('Check-In', (res.payload as string) ?? 'Could not save this check-in time.');
      return;
    }
    setFormVisible(false);
  };

  const confirmDelete = (timer: CheckinTimer) => {
    setModal({
      visible: true,
      title: 'Remove Check-In',
      message: `Remove the ${timer.time} check-in? This can't be undone.`,
      buttons: [
        { label: 'Cancel', cancel: true },
        {
          label: 'Remove',
          destructive: true,
          onPress: async () => {
            const res = await dispatch(removeCheckinTimer(timer.timer_id));
            if ((res as any).meta?.requestStatus === 'rejected') {
              showError('Check-In', (res.payload as string) ?? 'Could not remove this check-in time.');
            }
          },
        },
      ],
    });
  };

  const togglePaused = async (timer: CheckinTimer, value: boolean) => {
    const res = await dispatch(updateCheckinTimer({
      timer_id: timer.timer_id, status: value ? 'active' : 'cancelled',
    }));
    if ((res as any).meta?.requestStatus === 'rejected') {
      showError('Check-In', (res.payload as string) ?? 'Could not update this check-in time.');
    }
  };

  const visibleTimers = timers.filter(t => t.status !== 'deleted');

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Check-In" onBack={goBack} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.subheading}>
          Reviel reaches out at the times you set below — a gentle nudge to check in with
          yourself. Up to {MAX_ACTIVE} active at once.
        </Text>

        {isLoading && timers.length === 0 ? (
          <ActivityIndicator style={{ marginTop: 24 }} color="rgba(255,255,255,0.6)" />
        ) : visibleTimers.length === 0 ? (
          <View style={styles.notice}>
            <Ionicons name="alarm-outline" size={18} color="rgba(255,255,255,0.5)" />
            <Text style={styles.noticeText}>No check-ins set yet.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {visibleTimers.map((t, i) => {
              const paused = t.status === 'cancelled';
              return (
                <TouchableOpacity
                  key={t.timer_id}
                  style={styles.row}
                  onPress={() => openEdit(t)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.priorityDot, { backgroundColor: priorityColor(t.priority) }]} />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle}>{t.time}</Text>
                    <Text style={styles.rowSub}>
                      {ROUTINE_LABEL[t.routine]} · {t.priority}
                      {t.status === 'snooze' ? ' · Snoozed' : paused ? ' · Paused' : ''}
                    </Text>
                  </View>
                  <Switch
                    value={t.status !== 'cancelled'}
                    onValueChange={(v) => togglePaused(t, v)}
                    trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(120,180,255,0.7)' }}
                    thumbColor="#ffffff"
                  />
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => confirmDelete(t)}
                    hitSlop={8}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="trash-outline" size={17} color="rgba(255,100,100,0.8)" />
                  </TouchableOpacity>
                  {i < visibleTimers.length - 1 && <View style={styles.divider} />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <TouchableOpacity
          style={[styles.addBtn, atCap && styles.addBtnDisabled]}
          onPress={openAdd}
          activeOpacity={0.85}
          disabled={atCap}
        >
          <Ionicons name="add" size={18} color={atCap ? 'rgba(255,255,255,0.35)' : '#fff'} />
          <Text style={[styles.addBtnText, atCap && styles.addBtnTextDisabled]}>
            {atCap ? `Max ${MAX_ACTIVE} active check-ins` : 'Add check-in'}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal transparent animationType="fade" visible={formVisible} onRequestClose={closeForm}>
        <Pressable style={styles.formBackdrop} onPress={closeForm}>
          <Pressable style={styles.formCard}>
            <Text style={styles.formTitle}>{editing ? 'Edit Check-In' : 'New Check-In'}</Text>

            <Text style={styles.formLabel}>Time</Text>
            <View style={styles.chipWrap}>
              {TIME_OPTIONS.map((time) => {
                const active = formTime === time;
                return (
                  <TouchableOpacity
                    key={time}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setFormTime(time)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{time}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.formLabel}>Routine</Text>
            <View style={styles.segmentRow}>
              {ROUTINES.map((r) => {
                const active = formRoutine === r.key;
                return (
                  <TouchableOpacity
                    key={r.key}
                    style={[styles.segment, active && styles.segmentActive]}
                    onPress={() => setFormRoutine(r.key)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{r.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.formLabel}>Priority</Text>
            <View style={styles.segmentRow}>
              {PRIORITIES.map((p) => {
                const active = formPriority === p.key;
                return (
                  <TouchableOpacity
                    key={p.key}
                    style={[styles.segment, active && { backgroundColor: p.color, borderColor: p.color }]}
                    onPress={() => setFormPriority(p.key)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{p.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.formBtnRow}>
              <TouchableOpacity
                style={[styles.formBtn, styles.formBtnDivider]}
                onPress={closeForm}
                activeOpacity={0.7}
                disabled={saving}
              >
                <Text style={styles.formBtnTextCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.formBtn}
                onPress={save}
                activeOpacity={0.7}
                disabled={saving || !formTime}
              >
                {saving
                  ? <ActivityIndicator size="small" color="#ffffff" />
                  : <Text style={styles.formBtnText}>Save</Text>}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 40 },

  subheading: { fontSize: 14, color: 'rgba(255,255,255,0.5)', lineHeight: 21, marginBottom: 22 },

  notice: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', padding: 16,
  },
  noticeText: { flex: 1, fontSize: 13, color: 'rgba(255,255,255,0.6)', lineHeight: 19 },

  list: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', overflow: 'hidden',
  },
  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 13, gap: 12,
  },
  priorityDot: { width: 8, height: 8, borderRadius: 4 },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '600', color: '#fff' },
  rowSub: { fontSize: 12, color: 'rgba(255,255,255,0.5)' },
  deleteBtn: { paddingLeft: 4 },
  divider: {
    position: 'absolute', bottom: 0, left: 14, right: 0, height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },

  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 50,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 15, marginTop: 18,
  },
  addBtnDisabled: { borderColor: 'rgba(255,255,255,0.08)' },
  addBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
  addBtnTextDisabled: { color: 'rgba(255,255,255,0.35)' },

  // form modal
  formBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  formCard: {
    width: '100%', maxWidth: 420, backgroundColor: '#111d35', borderRadius: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', padding: 20,
  },
  formTitle: { fontSize: 17, fontWeight: '700', color: '#fff', textAlign: 'center', marginBottom: 18 },
  formLabel: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.5)', letterSpacing: 0.6, marginBottom: 10, marginTop: 4 },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
  },
  chipActive: { backgroundColor: 'rgba(120,180,255,0.9)', borderColor: 'rgba(120,180,255,0.9)' },
  chipText: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  chipTextActive: { color: '#08162A' },

  segmentRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  segment: {
    flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
  },
  segmentActive: { backgroundColor: 'rgba(120,180,255,0.9)', borderColor: 'rgba(120,180,255,0.9)' },
  segmentText: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  segmentTextActive: { color: '#08162A' },

  formBtnRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', marginTop: 18, paddingTop: 4 },
  formBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  formBtnDivider: { borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.1)' },
  formBtnText: { fontSize: 16, fontWeight: '600', color: '#ffffff' },
  formBtnTextCancel: { fontSize: 16, fontWeight: '400', color: 'rgba(255,255,255,0.5)' },
});
