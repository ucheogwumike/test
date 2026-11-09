import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  ActivityIndicator, Linking, Platform,
} from 'react-native';
import { CaretLeft, CaretRight, ChatText, Microphone, ShieldCheck, Trash, Copy, Check } from 'phosphor-react-native';
import * as Clipboard from 'expo-clipboard';
import { reachoutApi } from '../../../api/intelligence';
import type { ReachoutVoiceNote, Transcription, TranscriptionSegment } from '../../../types/api';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import VoiceNotePlayer, { type TranscriptLine } from './VoiceNotePlayer';
import RecordVoiceNoteModal from './RecordVoiceNoteModal';
import ConfirmModal from '../../../components/ConfirmModal';

const MOMENTS = [
  'When I need to keep going',
  'When I feel down',
  'When I need a hug',
  'When I miss you',
];

type Tab = 'create' | 'library';
type InviteStep = 'idle' | 'generating' | 'ready';

interface Props {
  onBack: () => void;
  /** Opens straight to the library, pre-highlighting this note. */
  highlightNoteId?: string;
}

function shareText(url: string) {
  return `I'd love to hear your voice. Could you leave me a short note here? ${url}`;
}

function isSegment(value: unknown): value is TranscriptionSegment {
  return typeof value === 'object' && value !== null && 'text' in value;
}

/** Normalizes the transcription field to an array of segments regardless of
 * which shape the backend sent: plain string, a single segment, or a full
 * array of timestamped segments. */
function asSegments(transcription: Transcription): TranscriptionSegment[] {
  if (!transcription) return [];
  if (typeof transcription === 'string') return [{ start: 0, end: 0, text: transcription }];
  if (Array.isArray(transcription)) return transcription.filter(isSegment);
  if (isSegment(transcription)) return [transcription];
  return [];
}

/** Plain-text preview for the library row — just the joined words. */
function transcriptionText(transcription: Transcription): string | null {
  const text = asSegments(transcription).map(s => s.text).join(' ').trim();
  return text || null;
}

/** Lines for the karaoke player. When every segment carries real timestamps
 * (i.e. the backend transcribed with timing), use them as-is so the active
 * line tracks actual playback position. Otherwise — plain text, or a
 * backend response with no timing — fall back to evenly-sized word chunks
 * that the player estimates progress through from playback ratio. */
function transcriptionLines(transcription: Transcription): TranscriptLine[] {
  const segments = asSegments(transcription);
  if (segments.length === 0) return [];

  const hasTimestamps = segments.every(s => s.end > s.start);
  if (hasTimestamps) {
    return segments.map(s => ({ text: s.text, start: s.start, end: s.end }));
  }

  const words = segments.map(s => s.text).join(' ').trim().split(/\s+/).filter(Boolean);
  const lines: TranscriptLine[] = [];
  for (let i = 0; i < words.length; i += 8) {
    lines.push({ text: words.slice(i, i + 8).join(' ') });
  }
  return lines;
}

async function sendViaSms(url: string) {
  const encoded = encodeURIComponent(shareText(url));
  const sep = Platform.OS === 'ios' ? '&' : '?';
  await Linking.openURL(`sms:${sep}body=${encoded}`);
}

async function sendViaWhatsApp(url: string) {
  const encoded = encodeURIComponent(shareText(url));
  const appUrl = `whatsapp://send?text=${encoded}`;
  const canOpenApp = await Linking.canOpenURL(appUrl);
  if (canOpenApp) {
    await Linking.openURL(appUrl);
  } else {
    await Linking.openURL(`https://wa.me/?text=${encoded}`);
  }
}

export default function VoiceNotesScreen({ onBack, highlightNoteId }: Props) {
  const [tab, setTab] = useState<Tab>(highlightNoteId ? 'library' : 'create');
  const [selectedMoment, setSelectedMoment] = useState(MOMENTS[0]);

  const [inviteStep, setInviteStep] = useState<InviteStep>('idle');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const [notes, setNotes] = useState<ReachoutVoiceNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const [playerNote, setPlayerNote] = useState<ReachoutVoiceNote | null>(null);
  const [openingNoteId, setOpeningNoteId] = useState<string | null>(null);
  const [recordModalVisible, setRecordModalVisible] = useState(false);
  const [openNoteErrorVisible, setOpenNoteErrorVisible] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleteErrorVisible, setDeleteErrorVisible] = useState(false);

  const loadNotes = useCallback(async () => {
    setNotesLoading(true);
    setNotesError(null);
    try {
      const { data } = await reachoutApi.listVoiceNotes();
      console.log('listVoiceNotes response', data);
      setNotes(data?.data?.reachouts ?? []);
    } catch {
      setNotesError('Could not load your reach-outs. Please try again.');
    } finally {
      setNotesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'library') void loadNotes();
  }, [tab, loadNotes]);

  const startInvite = async () => {
    setInviteStep('generating');
    setInviteError(null);
    try {
      const { data } = await reachoutApi.generate({ prompt: selectedMoment });
      const url = data?.data?.reachout_url;
      if (!url) throw new Error('No link returned');
      setInviteUrl(url);
      setInviteStep('ready');
    } catch {
      setInviteError('Could not create a link. Please try again.');
      setInviteStep('idle');
    }
  };

  const resetInvite = () => {
    setInviteStep('idle');
    setInviteUrl(null);
    setInviteError(null);
    setLinkCopied(false);
  };

  const copyInviteLink = async () => {
    if (!inviteUrl) return;
    await Clipboard.setStringAsync(inviteUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const openNote = async (utilitiesId: string) => {
    setOpeningNoteId(utilitiesId);
    try {
      const { data } = await reachoutApi.getVoiceNote(utilitiesId);
      const note = data?.data;
      if (!note?.voicenote_url) throw new Error('No voicenote url returned');
      setPlayerNote(note);
    } catch {
      setOpenNoteErrorVisible(true);
    } finally {
      setOpeningNoteId(null);
    }
  };

  const handleNoteRecorded = (note: ReachoutVoiceNote) => {
    setRecordModalVisible(false);
    setNotes(prev => [note, ...prev]);
    setTab('library');
  };

  const removeNote = (utilitiesId: string) => setPendingDeleteId(utilitiesId);

  const confirmRemoveNote = async () => {
    const utilitiesId = pendingDeleteId;
    if (!utilitiesId) return;
    try {
      await reachoutApi.deleteVoiceNote(utilitiesId);
      setNotes(prev => prev.filter(n => n.utilities_id !== utilitiesId));
    } catch {
      setDeleteErrorVisible(true);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Voice notes</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, tab === 'create' && styles.tabActive]}
          onPress={() => setTab('create')}
          activeOpacity={0.75}
        >
          <Text style={[styles.tabText, tab === 'create' && styles.tabTextActive]}>Create</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'library' && styles.tabActive]}
          onPress={() => setTab('library')}
          activeOpacity={0.75}
        >
          <Text style={[styles.tabText, tab === 'library' && styles.tabTextActive]}>Library</Text>
        </TouchableOpacity>
      </View>

      {tab === 'create' ? (
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>Create a voice{'\n'}note</Text>
          <Text style={styles.subtitle}>
            Invite someone you trust to leave a short note for the moments you need it most. Private by default.
          </Text>

          <View style={styles.moments}>
            {MOMENTS.map(m => (
              <TouchableOpacity
                key={m}
                style={[styles.momentChip, selectedMoment === m && styles.momentChipActive]}
                onPress={() => setSelectedMoment(m)}
                activeOpacity={0.75}
              >
                <Text style={[styles.momentText, selectedMoment === m && styles.momentTextActive]}>
                  {m}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.actionCard, styles.actionCardSpacing]}
            onPress={() => setRecordModalVisible(true)}
            activeOpacity={0.75}
          >
            <View style={styles.actionIcon}>
              <Microphone size={22} color={colors.paper} weight="regular" />
            </View>
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>Record for future you</Text>
              <Text style={styles.actionSub}>Up to 30 seconds</Text>
            </View>
            <CaretRight size={16} color={colors.frostText} weight="bold" />
          </TouchableOpacity>

          {inviteStep === 'idle' && (
            <TouchableOpacity style={styles.actionCard} onPress={startInvite} activeOpacity={0.75}>
              <View style={styles.actionIcon}>
                <ShieldCheck size={22} color={colors.paper} weight="regular" />
              </View>
              <View style={styles.actionText}>
                <Text style={styles.actionTitle}>Invite someone you trust</Text>
                <Text style={styles.actionSub}>One private note</Text>
              </View>
              <CaretRight size={16} color={colors.frostText} weight="bold" />
            </TouchableOpacity>
          )}

          {inviteStep === 'generating' && (
            <View style={styles.actionCard}>
              <ActivityIndicator color={colors.paper} />
              <Text style={[styles.actionTitle, { marginLeft: 12 }]}>Creating your link…</Text>
            </View>
          )}

          {inviteError && <Text style={styles.errorText}>{inviteError}</Text>}

          {inviteStep === 'ready' && inviteUrl && (
            <View style={styles.inviteReady}>
              <Text style={styles.inviteReadyTitle}>Your link is ready</Text>
              <Text style={styles.inviteReadySub}>
                Send it to someone you trust. It can only be used once, and expires in 7 days.
              </Text>
              <TouchableOpacity
                style={styles.linkPill}
                onPress={copyInviteLink}
                activeOpacity={0.7}
              >
                <Text style={styles.linkPillText} numberOfLines={1}>{inviteUrl}</Text>
                {linkCopied ? (
                  <Check size={16} color={colors.paper} weight="bold" />
                ) : (
                  <Copy size={16} color={colors.frostText} weight="regular" />
                )}
              </TouchableOpacity>
              {linkCopied && <Text style={styles.copiedText}>Copied to clipboard</Text>}

              <View style={styles.shareRow}>
                <TouchableOpacity
                  style={styles.shareBtn}
                  onPress={() => void sendViaSms(inviteUrl)}
                  activeOpacity={0.8}
                >
                  <ChatText size={20} color={colors.paper} weight="regular" />
                  <Text style={styles.shareBtnText}>Text</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.shareBtn}
                  onPress={() => void sendViaWhatsApp(inviteUrl)}
                  activeOpacity={0.8}
                >
                  <ChatText size={20} color={colors.paper} weight="regular" />
                  <Text style={styles.shareBtnText}>WhatsApp</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.outlineBtn} onPress={resetInvite} activeOpacity={0.8}>
                <Text style={styles.outlineBtnText}>Create another link</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {notesLoading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.paper} />
            </View>
          ) : notesError ? (
            <Text style={styles.errorText}>{notesError}</Text>
          ) : notes.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No notes yet.</Text>
            </View>
          ) : (
            notes.map(note => {
              const canPlay = note.status === 'completed' && !!note.voicenote_url;
              const isHighlighted = note.utilities_id === highlightNoteId;
              const transcription = transcriptionText(note.transcription);
              return (
                <View key={note.utilities_id} style={[styles.noteCard, isHighlighted && styles.noteCardHighlighted]}>
                  <View style={styles.actionText}>
                    <Text style={styles.actionTitle}>
                      {note.status === 'completed' ? (note.title || 'Untitled note') : 'Awaiting a reply'}
                    </Text>
                    {!!transcription && (
                      <Text style={styles.actionSub} numberOfLines={2}>{transcription}</Text>
                    )}
                    {!transcription && (
                      <Text style={styles.actionSub}>
                        {note.status === 'pending' ? 'Not opened yet' : 'No transcription'}
                      </Text>
                    )}
                  </View>
                  {canPlay && (
                    <TouchableOpacity
                      onPress={() => void openNote(note.utilities_id)}
                      style={styles.noteIconBtn}
                      activeOpacity={0.75}
                      disabled={openingNoteId === note.utilities_id}
                    >
                      {openingNoteId === note.utilities_id ? (
                        <ActivityIndicator size="small" color={colors.frostText} />
                      ) : (
                        <CaretRight size={16} color={colors.frostText} weight="bold" />
                      )}
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => removeNote(note.utilities_id)}
                    style={styles.noteIconBtn}
                    activeOpacity={0.75}
                  >
                    <Trash size={16} color={colors.frostText} weight="regular" />
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <VoiceNotePlayer
        visible={!!playerNote}
        title={(playerNote?.title || 'Voice note')}
        audioUrl={playerNote?.voicenote_url ?? ''}
        lines={transcriptionLines(playerNote?.transcription ?? null)}
        onClose={() => setPlayerNote(null)}
      />

      <RecordVoiceNoteModal
        visible={recordModalVisible}
        onClose={() => setRecordModalVisible(false)}
        onSaved={handleNoteRecorded}
      />

      <ConfirmModal
        visible={openNoteErrorVisible}
        title="Could not open this voice note"
        message="Please try again."
        buttons={[{ label: 'OK' }]}
        onRequestClose={() => setOpenNoteErrorVisible(false)}
      />
      <ConfirmModal
        visible={!!pendingDeleteId}
        title="Delete this reach-out?"
        message="This cannot be undone."
        buttons={[
          { label: 'Cancel', variant: 'cancel' },
          { label: 'Delete', variant: 'destructive', onPress: () => void confirmRemoveNote() },
        ]}
        onRequestClose={() => setPendingDeleteId(null)}
      />
      <ConfirmModal
        visible={deleteErrorVisible}
        title="Could not delete this reach-out"
        message="Please try again."
        buttons={[{ label: 'OK' }]}
        onRequestClose={() => setDeleteErrorVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 17,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  headerSpacer: { width: 38 },

  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 20,
    backgroundColor: colors.frost,
    borderRadius: 25,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.frostBorder,
  },
  tab: {
    flex: 1,
    height: 38,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: {
    backgroundColor: colors.paper,
  },
  tabText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.frostText,
  },
  tabTextActive: {
    color: colors.seaDeep,
  },

  body: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 30,
    color: colors.paper,
    lineHeight: 38,
    marginBottom: 10,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.cloud,
    lineHeight: 22,
    marginBottom: 24,
  },

  moments: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  momentChip: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 22,
    backgroundColor: colors.frost,
    borderWidth: 1,
    borderColor: colors.frostBorder,
  },
  momentChipActive: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  momentText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.cloud,
  },
  momentTextActive: {
    color: colors.seaDeep,
  },

  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  actionCardSpacing: {
    marginBottom: 12,
  },
  actionIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.sea,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { flex: 1, gap: 2 },
  actionTitle: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
  actionSub: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.cloud,
  },

  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.frostText,
  },
  errorText: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.notificationDanger,
    marginTop: 4,
    marginBottom: 12,
  },

  inviteReady: {
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  inviteReadyTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 16,
    color: colors.paper,
  },
  inviteReadySub: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.cloud,
    marginBottom: 12,
  },
  linkPill: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frost,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  linkPillText: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.paper,
  },
  copiedText: {
    fontFamily: Archivo.Medium,
    fontSize: 12,
    color: colors.cloud,
    marginBottom: 14,
  },
  shareRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  shareBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.sea,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.paper,
  },
  outlineBtn: {
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 13,
    color: colors.paper,
  },

  noteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  noteCardHighlighted: {
    borderColor: colors.paper,
  },
  noteIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frost,
  },
});
