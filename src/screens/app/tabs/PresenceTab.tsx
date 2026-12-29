import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  Animated,
  Easing,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
  FlatList,
  Image,
  Modal,
  KeyboardAvoidingView,
  ActivityIndicator,
  Alert,
  AppState,
} from "react-native";
import {
  X, ArrowClockwise, ArrowUp, Microphone,
  Waves, RadioButton, Heart, Users, Cube, CaretRight, Play, MusicNotes,
  ThumbsUp, ThumbsDown, CalendarBlank, PencilSimple,
  type IconProps as PhosphorIconProps,
} from "phosphor-react-native";
// expo-speech-recognition requires a native build (npx expo run:android).
// Fall back to the JS-layer SpeechRecognition when the native module is absent
// so the app still works in Expo Go / plain Metro.
let ExpoWebSpeechRecognition: any = null;
try {
  const mod = require("expo-speech-recognition");
  ExpoWebSpeechRecognition = mod.ExpoWebSpeechRecognition ?? null;
} catch {
  // native module not linked yet
}

// Resolve the best available SpeechRecognition constructor
function getSpeechRecognition(): any {
  if (ExpoWebSpeechRecognition) return ExpoWebSpeechRecognition;
  if (typeof window !== "undefined") {
    return (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null;
  }
  return null;
}
import { useAppSelector } from "../../../hooks/useAppSelector";
import { useAppDispatch } from "../../../hooks/useAppDispatch";
import {
  sendMessage,
  clearMessages,
  clearIntelligenceError,
  hydrateChatSession,
  startChatSession,
  endChatSession,
  logFunctionUsage,
  submitReaction,
} from "../../../store/slices/intelligenceSlice";
import type { ChatMessage } from "../../../store/slices/intelligenceSlice";
import { TactilePressable } from "../../../components/TactilePressable";
import { CampaignPresenceBar, CampaignEntryPrompt } from "../../../features/campaigns/CampaignSurfaces";
import BroadcastingOrb from "../../../components/BroadcastingOrb";
import NowPlaying from "../resources/NowPlaying";
import NowPlayingBar from "../resources/NowPlayingBar";
import { playFromPlayMusicPayload } from "../../../lib/music";
import { fetchVoiceSettings } from "../../../store/slices/voiceSlice";
import { speechPath } from "../../../api/intelligence";
import { createPaceMeter, type SpeakingPace } from "../../../lib/voice/pace";
import { playSpeech, stopSpeech } from "../../../lib/voice/player";
import { useResponsive } from "../../../hooks/useResponsive";
import { useThemeGlassSurface } from "../../../hooks/useThemeGlassSurface";
import colors from "../../../constants/colors";
import { Archivo, CanelaText } from "../../../constants/fonts";

type IconComp = React.FC<PhosphorIconProps>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function stripHtml(html: string): string {
  return html
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ─── SlideIn ──────────────────────────────────────────────────────────────────

function SlideIn({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(32)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1, duration: 1100,
        easing: Easing.out(Easing.quad), useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0, duration: 1200,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

// ─── LoadingDots ──────────────────────────────────────────────────────────────

function LoadingDots() {
  const dots = [
    useRef(new Animated.Value(0.2)).current,
    useRef(new Animated.Value(0.2)).current,
    useRef(new Animated.Value(0.2)).current,
  ];

  useEffect(() => {
    const pulse = (anim: Animated.Value, delay: number) => {
      const run = () =>
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 560, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.2, duration: 560, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished) run(); });
      run();
    };
    dots.forEach((d, i) => pulse(d, i * 220));
    return () => dots.forEach((d) => d.stopAnimation());
  }, []);

  return (
    <View style={styles.loadingDots}>
      {dots.map((d, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity: d }]} />
      ))}
    </View>
  );
}

// ─── ListeningDots ────────────────────────────────────────────────────────────

function ListeningDots() {
  const dots = [
    useRef(new Animated.Value(0.4)).current,
    useRef(new Animated.Value(0.4)).current,
    useRef(new Animated.Value(0.4)).current,
  ];

  useEffect(() => {
    const pulse = (anim: Animated.Value, delay: number) => {
      const run = () =>
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.4, duration: 400, useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished) run(); });
      run();
    };
    dots.forEach((d, i) => pulse(d, i * 180));
    return () => dots.forEach((d) => d.stopAnimation());
  }, []);

  return (
    <View style={styles.listeningDots}>
      {dots.map((d, i) => (
        <Animated.View key={i} style={[styles.listeningDot, { opacity: d }]} />
      ))}
    </View>
  );
}

// ─── Reply reactions (thumbs up/down) ──────────────────────────────────────────
// Ported from "Reviel Frontend Integration: Reaction Feedback and Music"
// (2026-11-30): POST /api/intelligence/v2/reviel/chat/reaction, keyed to the
// chat_id every chat reply now carries. Hidden on a crisis reply or one with
// no chat_id (saving that turn failed server-side).

const FEEDBACK_OPTIONS: { id: string; label: string; subOptions?: { id: string; label: string }[] }[] = [
  { id: "style_tone", label: "Style or tone", subOptions: [
    { id: "too_long", label: "Too long" },
    { id: "too_many_questions", label: "Too many questions" },
    { id: "too_formal", label: "Too formal" },
    { id: "too_casual", label: "Too casual" },
  ] },
  { id: "not_helpful", label: "Not helpful", subOptions: [
    { id: "too_much_advice", label: "Too much advice" },
    { id: "not_this_exercise", label: "Not this exercise" },
    { id: "felt_generic", label: "Felt generic" },
    { id: "repeated_itself", label: "Repeated itself" },
  ] },
  { id: "didnt_get_me", label: "Didn't get me" },
  { id: "got_wrong", label: "Got something wrong", subOptions: [
    { id: "about_me", label: "About me" },
    { id: "other_info", label: "Other info" },
  ] },
  { id: "slow_buggy", label: "Slow or buggy", subOptions: [
    { id: "slow", label: "Slow" },
    { id: "feature_broken", label: "Music or feature didn't work" },
    { id: "wrong_timing", label: "Wrong timing" },
  ] },
  { id: "other", label: "Other" },
];

type FeedbackPicks = { option?: string; sub_option?: string; note?: string };

/**
 * The "down" refinement sheet. Closing it by any means (backdrop, the X, or
 * Done) sends exactly one reaction — whatever was picked, or a bare "down"
 * if nothing was, matching the integration doc's "closing the sheet without
 * picking still sends a bare down".
 */
function ReplyFeedbackSheet({ visible, onDone }: { visible: boolean; onDone: (picks: FeedbackPicks) => void }) {
  const [option, setOption] = useState<string | null>(null);
  const [subOption, setSubOption] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const drawerBackground = useThemeGlassSurface().replace(/[\d.]+\)$/, "0.97)");

  useEffect(() => {
    if (visible) { setOption(null); setSubOption(null); setNote(""); }
  }, [visible]);

  const finish = () => {
    onDone({
      ...(option ? { option } : {}),
      ...(subOption ? { sub_option: subOption } : {}),
      ...(note.trim() ? { note: note.trim().slice(0, 500) } : {}),
    });
  };

  const selected = FEEDBACK_OPTIONS.find(o => o.id === option);

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={finish}>
      <TouchableOpacity style={sheetStyles.backdrop} activeOpacity={1} onPress={finish} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[sheetStyles.drawer, { backgroundColor: drawerBackground }]}
      >
        <View style={sheetStyles.handle} />
        <Text style={feedbackStyles.title}>What didn't land?</Text>
        <View style={feedbackStyles.chipsWrap}>
          {FEEDBACK_OPTIONS.map(opt => (
            <TouchableOpacity
              key={opt.id}
              style={[feedbackStyles.chip, option === opt.id && feedbackStyles.chipActive]}
              onPress={() => { setOption(opt.id); setSubOption(null); }}
              activeOpacity={0.75}
            >
              <Text style={[feedbackStyles.chipText, option === opt.id && feedbackStyles.chipTextActive]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {selected?.subOptions && (
          <View style={[feedbackStyles.chipsWrap, feedbackStyles.subChipsWrap]}>
            {selected.subOptions.map(sub => (
              <TouchableOpacity
                key={sub.id}
                style={[feedbackStyles.chip, subOption === sub.id && feedbackStyles.chipActive]}
                onPress={() => setSubOption(sub.id)}
                activeOpacity={0.75}
              >
                <Text style={[feedbackStyles.chipText, subOption === sub.id && feedbackStyles.chipTextActive]}>{sub.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <TextInput
          style={feedbackStyles.note}
          placeholder="Anything else? (optional)"
          placeholderTextColor={colors.frostText}
          value={note}
          onChangeText={(t) => setNote(t.slice(0, 500))}
          multiline
        />
        <Text style={feedbackStyles.consent}>Your feedback and this reply are saved to help improve Reviel.</Text>
        <TouchableOpacity style={feedbackStyles.sendBtn} onPress={finish} activeOpacity={0.85}>
          <Text style={feedbackStyles.sendBtnText}>Done</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ReplyReactions({ message }: { message: ChatMessage }) {
  const dispatch = useAppDispatch();
  const pendingId = useAppSelector((s) => s.intelligence.reactionPendingId);
  const reactionError = useAppSelector((s) => s.intelligence.reactionError);
  const [sheetOpen, setSheetOpen] = useState(false);

  const chatId = message.response.chat_id;
  const busy = pendingId === message.id;
  const saved = message.reaction ?? null;
  const error = reactionError?.messageId === message.id ? reactionError.message : null;

  if (!chatId || message.response.crisis_support?.show) return null;

  const fire = (value: "up" | "down" | null, picks?: FeedbackPicks) => {
    if (busy) return;
    dispatch(submitReaction({
      messageId: message.id, chatId, value,
      functionName: message.response.function, state: message.response.state,
      ...picks,
    }));
  };

  const handleTap = (rating: "up" | "down") => {
    if (busy) return;
    if (saved?.value === rating) { fire(null); return; }
    if (rating === "down") { setSheetOpen(true); return; }
    fire("up");
  };

  return (
    <>
      <View style={styles.reactionRow}>
        {(["up", "down"] as const).map((rating) => {
          const Icon = rating === "up" ? ThumbsUp : ThumbsDown;
          const isSelected = saved?.value === rating;
          return (
            <TactilePressable
              key={rating}
              depth="soft"
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={rating === "up" ? "Helpful reply" : "Give feedback on this reply"}
              accessibilityState={{ selected: isSelected, disabled: busy }}
              onPress={() => handleTap(rating)}
              style={styles.reactionBtn}
            >
              <Icon size={17} weight={isSelected ? "fill" : "regular"} color={isSelected ? colors.sand : colors.frostText} />
            </TactilePressable>
          );
        })}
        {busy && <ActivityIndicator size="small" color={colors.sand} />}
      </View>
      {error ? <Text style={styles.reactionError}>{error}</Text> : null}
      <ReplyFeedbackSheet
        visible={sheetOpen}
        onDone={(picks) => { setSheetOpen(false); fire("down", picks); }}
      />
    </>
  );
}

// ─── MessageRow ───────────────────────────────────────────────────────────────

// The end-of-day recap (function: "dayCompile") is appended to the thread by
// a background job (day_plan.py's run_compile_for_user), not a live model
// turn — so unlike every other function here, it never carries real
// `options`. These stand in for the mockup's four radio choices; picking one
// and hitting Send composes them into one normal chat reply, same as any
// other message — there's no structured backend field for this answer
// (POST .../plan/compile/save takes only {date}), so sending it as a chat
// turn is the only way it actually reaches the model.
const DAY_COMPILE_REACTIONS = [
  'It felt more manageable.',
  'Some parts helped.',
  'I still felt overwhelmed.',
  "My day didn't go as planned.",
];

function DayCompileForm({ onSend }: { onSend: (text: string) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);

  if (sent) {
    return <Text style={styles.dayCompileSentText}>Thanks — noted.</Text>;
  }

  const send = () => {
    if (!selected) return;
    onSend(note.trim() ? `${selected} ${note.trim()}` : selected);
    setSent(true);
  };

  return (
    <View style={styles.dayCompileForm}>
      {DAY_COMPILE_REACTIONS.map((opt) => (
        <TouchableOpacity
          key={opt}
          style={styles.dayCompileOption}
          onPress={() => setSelected(opt)}
          activeOpacity={0.7}
        >
          <Text style={styles.dayCompileOptionText}>{opt.replace(/\.$/, '')}</Text>
          <View style={[styles.radioCircle, selected === opt && styles.radioCircleActive]}>
            {selected === opt && <View style={styles.radioDot} />}
          </View>
        </TouchableOpacity>
      ))}
      <Text style={styles.dayCompileNoteLabel}>Anything you'd like to do differently tomorrow?</Text>
      <View style={styles.dayCompileNoteRow}>
        <PencilSimple size={14} color={colors.frostText} />
        <TextInput
          style={styles.dayCompileNoteInput}
          placeholder="Less back-to-back after lunch"
          placeholderTextColor={colors.muted}
          value={note}
          onChangeText={setNote}
        />
      </View>
      <TouchableOpacity
        style={[styles.dayCompileSend, !selected && styles.dayCompileSendDisabled]}
        disabled={!selected}
        onPress={send}
        activeOpacity={0.8}
      >
        <Text style={styles.dayCompileSendText}>Send</Text>
      </TouchableOpacity>
    </View>
  );
}

// crisis_support.show/urgency are both derived server-side from the
// validated state + crisis score (routes.py's _crisis_support), never from
// the model's own wording — "the app supplies" the actual numbers/contacts
// (routes.py's comment on _crisis_fallback_response), which until this card
// it never actually did: the flag only hid the thumbs-up/down row below.
function CrisisHelpCard({ urgency, onGetHelp, onReachOut }: {
  urgency: 'immediate_danger' | 'support';
  onGetHelp: () => void;
  onReachOut: () => void;
}) {
  return (
    <View style={styles.crisisCard}>
      <Text style={styles.crisisTitle}>Real help, right now</Text>
      <Text style={styles.crisisBody}>
        {urgency === 'immediate_danger'
          ? 'If you are in immediate danger, contact emergency services now.'
          : 'A real person can talk with you right now, any time of day.'}
      </Text>
      <TouchableOpacity style={styles.crisisPrimaryBtn} onPress={onGetHelp} activeOpacity={0.85}>
        <Text style={styles.crisisPrimaryBtnText}>Get help now</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.crisisSecondaryBtn} onPress={onReachOut} activeOpacity={0.85}>
        <Text style={styles.crisisSecondaryBtnText}>Reach out to someone</Text>
      </TouchableOpacity>
    </View>
  );
}

function MessageRow({
  message, showOptions, onOptionPress, onGoToHelp, onGoToReachOut,
}: {
  message: ChatMessage;
  showOptions: boolean;
  onOptionPress: (opt: string) => void;
  onGoToHelp: () => void;
  onGoToReachOut: () => void;
}) {
  const { userText, response } = message;
  const isDayCompile = response.function === 'dayCompile';
  const options = !isDayCompile && response.options?.length ? response.options : undefined;
  const crisis = response.crisis_support?.show ? response.crisis_support : null;
  return (
    <SlideIn>
      <View style={styles.messageRow}>
        {userText ? (
          <View style={styles.userBubbleRow}>
            <View style={styles.userBubble}>
              <Text style={styles.userBubbleText}>{userText}</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.aiRow}>
          <Text style={styles.aiText}>{stripHtml(response.message)}</Text>
          <ReplyReactions message={message} />
        </View>
        {crisis && (
          <CrisisHelpCard
            urgency={crisis.urgency ?? 'support'}
            onGetHelp={onGoToHelp}
            onReachOut={onGoToReachOut}
          />
        )}
        {showOptions && isDayCompile && <DayCompileForm onSend={onOptionPress} />}
        {showOptions && !isDayCompile && options && options.length > 0 && (
          <View style={styles.optionsRow}>
            {options.map((opt, i) => (
              <TouchableOpacity key={i} style={styles.optionChip} onPress={() => onOptionPress(opt)} activeOpacity={0.7}>
                <Text style={styles.optionText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </SlideIn>
  );
}

// ─── PendingRow ───────────────────────────────────────────────────────────────

function PendingRow({ userText }: { userText?: string }) {
  return (
    <SlideIn>
      <View style={styles.messageRow}>
        {userText ? (
          <View style={styles.userBubbleRow}>
            <View style={styles.userBubble}>
              <Text style={styles.userBubbleText}>{userText}</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.aiRow}><LoadingDots /></View>
      </View>
    </SlideIn>
  );
}

// ─── ErrorRow ─────────────────────────────────────────────────────────────────

function ErrorRow({ userText, onRetry, onDismiss }: { userText: string; onRetry: () => void; onDismiss: () => void }) {
  return (
    <SlideIn>
      <View style={styles.messageRow}>
        <View style={styles.userBubbleRow}>
          <View style={styles.userBubble}>
            <Text style={styles.userBubbleText}>{userText}</Text>
          </View>
        </View>
        <View style={styles.aiRow}>
          <Text style={styles.errorText}>Reviel couldn{"'"}t respond. Check your connection and try again.</Text>
          <View style={styles.errorActions}>
            <TouchableOpacity style={styles.retryBtn} onPress={onRetry} activeOpacity={0.7}>
              <ArrowClockwise size={13} color={colors.cloud} weight="regular" style={{ marginRight: 5 }} />
              <Text style={styles.retryBtnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onDismiss} activeOpacity={0.7} style={styles.dismissBtn}>
              <X size={15} color={colors.frostText} weight="regular" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SlideIn>
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────

const COPING_FUNCTIONS = new Set([
  'cognitiveUnload', 'worryTimeBoxing', 'stopTechnique', 'mentalSnap',
  'oneThingOnly', 'catastropheScale', 'tenTenTenRule', 'radicalAcceptanceStatement',
  'cryingPermission', 'scribbleRelease', 'unsendableLetterWriting', 'eftTapping',
  'shakeOutTension', 'movementReset', 'bilateralWalk', 'progressiveMuscleRelaxation',
  'sensoryReset', 'iceGrounding', 'soundGrounding', 'aromatherapyAnchor',
  'tasteAnchor', 'coldFaceImmersion', 'quickResponse',
]);

// Silence detection: auto-send after this many ms of no new transcript
const SILENCE_THRESHOLD_MS = 2200;
// A mic that opened by itself after a spoken reply closes again if nobody speaks.
const REOPENED_MIC_IDLE_MS = 10_000;

interface PresenceTabProps {
  onGoToBreathing: (duration: number) => void;
  onGoToGrounding: () => void;
  onGoToCoping: () => void;
  onGoToReachOut: () => void;
  onGoToPerspective: () => void;
  onGoToVoiceNotes: (voiceNoteId?: string) => void;
  onGoToPlanYourDay: () => void;
  onGoToHelp: () => void;
  /** Another screen (settings, a modal) is open on top of this one. */
  covered?: boolean;
}

function parseBreathingDuration(raw: string | number | undefined): number {
  if (typeof raw === "number") return raw;
  const match = String(raw ?? "").match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 30;
}

// ─── Regulation picker (orb tap) ───────────────────────────────────────────────
// The empty-state orb recommends an exercise — REVIEL's last suggested
// function if there is one, otherwise breathing — and lets the person open a
// different one instead. Ported from the reference app's REGULATION_TOOLS /
// "This isn't landing" pattern, wired to this app's own exercise screens
// rather than a separate inline session.

type RegulationKey = "breathe" | "ground" | "coping" | "perspective" | "reachout";

const REGULATION_OPTIONS: { key: RegulationKey; Icon: IconComp; title: string; summary: string; demand: string }[] = [
  { key: "breathe",     Icon: Waves,       title: "Breathe",     summary: "Follow a steady rhythm, one breath at a time.", demand: "1 min" },
  { key: "ground",      Icon: RadioButton, title: "Ground",      summary: "Let the room bring you back to the present.", demand: "2 min" },
  { key: "coping",      Icon: Heart,       title: "Coping",      summary: "Ease through a few simple movements when your body needs an outlet.", demand: "3 min" },
  { key: "perspective", Icon: Cube,        title: "Perspective", summary: "Make room for another view without dismissing what is hard.", demand: "3 min" },
  { key: "reachout",    Icon: Users,       title: "Reach out",   summary: "Find a few words for someone you trust.", demand: "Person" },
];

function RegulationPickerSheet({
  visible, recommendedKey, onSelect, onClose,
}: {
  visible: boolean;
  recommendedKey: RegulationKey;
  onSelect: (key: RegulationKey) => void;
  onClose: () => void;
}) {
  const recommended = REGULATION_OPTIONS.find(o => o.key === recommendedKey) ?? REGULATION_OPTIONS[0];
  const others = REGULATION_OPTIONS.filter(o => o.key !== recommended.key);
  // Same theme tint as the nav chrome, made near-opaque so the sheet stays legible over the screen behind it.
  const drawerBackground = useThemeGlassSurface().replace(/[\d.]+\)$/, "0.97)");

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={sheetStyles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[sheetStyles.drawer, { backgroundColor: drawerBackground }]}>
        <View style={sheetStyles.handle} />
        <Text style={sheetStyles.eyebrow}>SUGGESTED FOR YOU</Text>

        <TouchableOpacity
          style={sheetStyles.primaryCard}
          activeOpacity={0.85}
          onPress={() => onSelect(recommended.key)}
        >
          <View style={sheetStyles.primaryIconWrap}>
            <recommended.Icon size={22} color={colors.paper} weight="regular" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={sheetStyles.primaryTitle}>{recommended.title}</Text>
            <Text style={sheetStyles.primarySummary}>{recommended.summary}</Text>
          </View>
          <CaretRight size={16} color={colors.frostText} weight="bold" />
        </TouchableOpacity>

        <Text style={sheetStyles.listLabel}>OR TRY SOMETHING ELSE</Text>
        <View style={sheetStyles.list}>
          {others.map(opt => (
            <TouchableOpacity
              key={opt.key}
              style={sheetStyles.row}
              activeOpacity={0.75}
              onPress={() => onSelect(opt.key)}
            >
              <opt.Icon size={18} color={colors.cloud} weight="regular" />
              <Text style={sheetStyles.rowTitle}>{opt.title}</Text>
              <Text style={sheetStyles.rowDemand}>{opt.demand}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const sheetStyles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.modalBackdrop },
  drawer: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: colors.ink,
    borderTopLeftRadius: 22, borderTopRightRadius: 22,
    borderTopWidth: 1, borderColor: colors.frostBorder,
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 44,
  },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: colors.frostBorder, alignSelf: "center", marginBottom: 18 },
  eyebrow: { fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 1.2, color: colors.frostText, marginBottom: 10 },
  primaryCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassSeaBorder,
    borderRadius: 16, padding: 14, marginBottom: 20,
  },
  primaryIconWrap: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.glassStrong, alignItems: "center", justifyContent: "center",
  },
  primaryTitle: { fontFamily: CanelaText.Medium, fontSize: 16, color: colors.paper },
  primarySummary: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud, marginTop: 2, lineHeight: 17 },
  listLabel: { fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 1.2, color: colors.frostText, marginBottom: 10 },
  list: { gap: 8 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 13, paddingHorizontal: 14, borderRadius: 12,
    backgroundColor: colors.frost, borderWidth: 0.5, borderColor: colors.frostBorder,
  },
  rowTitle: { flex: 1, fontFamily: Archivo.Medium, fontSize: 14, color: colors.paper },
  rowDemand: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },
});

const feedbackStyles = StyleSheet.create({
  title: { fontFamily: CanelaText.Medium, fontSize: 16, color: colors.paper, marginBottom: 14 },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  subChipsWrap: { marginTop: 10 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18,
    borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
  },
  chipActive: { backgroundColor: colors.glassStrong, borderColor: colors.sand },
  chipText: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 13 },
  chipTextActive: { color: colors.sand },
  note: {
    marginTop: 16, minHeight: 56, maxHeight: 110,
    borderRadius: 14, borderWidth: 1, borderColor: colors.frostBorder,
    backgroundColor: colors.frost, color: colors.paper,
    fontFamily: Archivo.Regular, fontSize: 14, padding: 12, textAlignVertical: "top",
  },
  consent: { marginTop: 10, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, color: colors.frostText },
  sendBtn: {
    marginTop: 18, borderRadius: 16, paddingVertical: 13, alignItems: "center",
    backgroundColor: colors.glassSeaStrong, borderWidth: 1, borderColor: colors.glassSeaBorder,
  },
  sendBtnText: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 14 },
});

// ─── PresenceTab ──────────────────────────────────────────────────────────────

export default function PresenceTab({ onGoToBreathing, onGoToGrounding, onGoToCoping, onGoToReachOut, onGoToPerspective, onGoToVoiceNotes, onGoToPlanYourDay, onGoToHelp, covered = false }: PresenceTabProps) {
  const { isTablet } = useResponsive();
  const orbGifSize = isTablet ? 200 : 120;
  const dispatch  = useAppDispatch();
  const messages  = useAppSelector((s) => s.intelligence.messages);
  const isLoading = useAppSelector((s) => s.intelligence.isLoading);
  const error     = useAppSelector((s) => s.intelligence.error);
  const pendingUserText = useAppSelector((s) => s.intelligence.pendingUserText);
  const lastResponse    = useAppSelector((s) => s.intelligence.lastResponse);
  const chatSessionId   = useAppSelector((s) => s.intelligence.chatSessionId);
  const user = useAppSelector((s) => s.auth.user);
  const spokenReplies = useAppSelector((s) => s.voice.enabled && s.voice.choice.spoken_replies);

  const [message,      setMessage]      = useState("");
  const [showHistory,  setShowHistory]  = useState(true);
  const [isListening,  setIsListening]  = useState(false);
  const [isSpeaking,   setIsSpeaking]   = useState(false);
  // Live transcript shown under the GIF while listening
  const [liveTranscript, setLiveTranscript] = useState("");
  const [regulationPickerOpen, setRegulationPickerOpen] = useState(false);
  const [showNowPlaying, setShowNowPlaying] = useState(false);

  const recognitionRef    = useRef<any>(null);
  const silenceTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalTranscriptRef = useRef<string>("");
  const shouldSpeakResponse = useRef(false);
  // Whole voice conversation session — stays true across multiple speak/listen
  // turns until the user explicitly cancels, independent of any single native
  // recognition instance's lifecycle.
  const conversationActiveRef = useRef(false);
  // True while the AI's TTS reply is audibly playing. Recognition is never
  // started while this is true, and any stray result is dropped — without
  // this, the mic can pick up the AI's own voice from the speaker and
  // re-submit it as if the user had spoken.
  const isSpeakingRef = useRef(false);
  // Bumped every time a recognition instance is (re)started or torn down.
  // Every event handler closes over the id it was created with and checks
  // it's still current before doing anything — this is what makes a leaked
  // or overlapping instance (e.g. one still awaiting a permission check when
  // a new one starts) a guaranteed no-op instead of a second live listener.
  const sessionIdRef = useRef(0);
  // Bumped when a spoken reply starts or is ended by the person.
  const speechRunRef = useRef(0);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const askingPermissionRef = useRef(false);
  const paceMeterRef = useRef(createPaceMeter());
  const turnPaceRef = useRef<SpeakingPace>("normal");
  // Said while Reviel was still answering: sent as soon as that turn is over.
  const waitingTextRef = useRef("");
  const lastMessageCount    = useRef(messages.length);

  const hasMessages    = messages.length > 0;
  const showChatContent = hasMessages || isLoading || !!error;

  // ── Spoken reply, then listen again ───────────────────────────────────────
  // Only a message sent by voice is answered out loud. When Reviel finishes,
  // the mic opens again. If the voice is off or fails, the reply is on screen
  // and the mic stays off, so it never opens without the person expecting it.
  useEffect(() => {
    if (!isLoading && messages.length > lastMessageCount.current && shouldSpeakResponse.current) {
      shouldSpeakResponse.current = false;
      const chatId = messages[messages.length - 1]?.response?.chat_id;
      if (chatId && spokenReplies && conversationActiveRef.current) speakReply(chatId);
      else conversationActiveRef.current = false;
    }
    lastMessageCount.current = messages.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, isLoading]);

  const speakReply = async (chatId: string) => {
    const run = ++speechRunRef.current;
    isSpeakingRef.current = true;
    _stopRecognition();
    setIsListening(false);
    const result = await playSpeech(speechPath(chatId, turnPaceRef.current), () => setIsSpeaking(true));
    if (speechRunRef.current !== run) return; // ended by the person, who decides what's next
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    if (result !== 'finished') {
      conversationActiveRef.current = false;
      return;
    }
    // Small settle delay so trailing playback audio doesn't bleed into the
    // next recognition instance and get misread as user speech.
    setTimeout(() => {
      if (speechRunRef.current !== run || !conversationActiveRef.current) return;
      idleTimerRef.current = setTimeout(endVoice, REOPENED_MIC_IDLE_MS);
      startRecognitionInstance();
    }, 400);
  };

  // Stops everything voice: the reply being spoken, the mic, and reopening it.
  const endVoice = () => {
    speechRunRef.current += 1;
    conversationActiveRef.current = false;
    isSpeakingRef.current = false;
    shouldSpeakResponse.current = false;
    stopSpeech();
    _stopRecognition();
    setIsSpeaking(false);
    setIsListening(false);
    setLiveTranscript("");
  };

  useEffect(() => {
    dispatch(fetchVoiceSettings());
  }, [dispatch]);

  // Never listen or speak behind another screen or with the app in the
  // background. Android also reports "background" under its mic permission
  // prompt, which must not cancel the turn that asked for it.
  useEffect(() => {
    if (covered) endVoice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covered]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" && !askingPermissionRef.current) endVoice();
    });
    return () => {
      sub.remove();
      endVoice();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Restore an in-progress chat session (survives app restarts) ──────────
  useEffect(() => {
    dispatch(hydrateChatSession());
  }, [dispatch]);

  // ── Recognition helpers ───────────────────────────────────────────────────
  // Fully tears down the current native recognition instance, including its
  // event handlers. Nulling the handlers (rather than just calling .stop())
  // is what unsubscribes them from the native event emitter — skipping this
  // step was why old listeners kept firing alongside new ones and every
  // transcript got duplicated once per leaked listener.
  const _stopRecognition = useCallback(() => {
    // Invalidate any instance currently running or mid-startup so its
    // callbacks become no-ops even if the native side never truly
    // unsubscribes them.
    sessionIdRef.current += 1;
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try { rec.stop(); } catch {}
      recognitionRef.current = null;
    }
  }, []);

  const _resetSilenceTimer = useCallback((transcript: string) => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      // Silence detected — auto-send. Mic goes off now and stays off through
      // the network round trip and the AI's spoken reply.
      const text = transcript.trim();
      if (text) {
        _stopRecognition();
        setIsListening(false);
        setLiveTranscript("");
        dispatchSendRef.current(text);
      }
    }, SILENCE_THRESHOLD_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mints a chat_session_id on the first message of a new thread; reuses the
  // active one otherwise. Falls back to sending without one if the mint call
  // fails, rather than blocking the message.
  const _ensureChatSession = useCallback(async (): Promise<string | null> => {
    if (chatSessionId) return chatSessionId;
    try {
      return await dispatch(startChatSession({ user_id: user?.user_id ?? "anonymous" })).unwrap();
    } catch {
      return null;
    }
  }, [dispatch, user, chatSessionId]);

  const _dispatchSend = useCallback((text: string) => {
    if (!text) return;
    if (waitingTextRef.current) text = `${waitingTextRef.current} ${text}`;
    if (isLoading) {
      waitingTextRef.current = text;
      return;
    }
    waitingTextRef.current = "";
    setMessage("");
    setShowHistory(false);
    shouldSpeakResponse.current = true;
    turnPaceRef.current = paceMeterRef.current.pace();
    setTimeout(async () => {
      dispatch(clearIntelligenceError());
      const sessionId = await _ensureChatSession();
      dispatch(sendMessage({ message: text, user_id: user?.user_id ?? "anonymous", chat_session_id: sessionId }));
      setShowHistory(true);
    }, 300);
  }, [dispatch, user, isLoading, _ensureChatSession]);
  // The mic's timers and events outlive a render. Through this they always send
  // with the current chat session, not the one from when they were created
  // (which started a new chat, without its history, on every spoken turn).
  const dispatchSendRef = useRef(_dispatchSend);
  dispatchSendRef.current = _dispatchSend;

  // Not while they are talking again: that would cut them off, and what they
  // say is added to the waiting words. If the turn before failed, its message
  // keeps the Retry row and the waiting words go in the text box instead.
  useEffect(() => {
    const text = waitingTextRef.current;
    if (!text || isLoading || isListening) return;
    if (error) {
      waitingTextRef.current = "";
      conversationActiveRef.current = false;
      setMessage((typed) => (typed ? `${typed} ${text}` : text));
      return;
    }
    waitingTextRef.current = "";
    dispatchSendRef.current(text);
  }, [isLoading, isListening, error]);

  // ── Start a single native recognition instance ────────────────────────────
  // This only manages one turn of capture. It gets called again after every
  // AI response (see the speak effect above) so the mic keeps listening for
  // the whole conversation, without ever tearing down the "Listening" overlay
  // in between turns.
  const startRecognitionInstance = useCallback(async () => {
    // Tear down whatever's currently running, then claim a fresh session id.
    // Anything from an older session — including a call to this same
    // function that's still mid-await below — is stale from this point on.
    if (recognitionRef.current) {
      // Restarting keeps the idle countdown of a mic that opened by itself.
      const idle = idleTimerRef.current;
      idleTimerRef.current = null;
      _stopRecognition();
      idleTimerRef.current = idle;
    }
    const mySession = ++sessionIdRef.current;
    const isStale = () => sessionIdRef.current !== mySession;

    setLiveTranscript("");
    finalTranscriptRef.current = "";
    paceMeterRef.current = createPaceMeter();

    // Try to request mic permission if the native module is available
    try {
      const mod = require("expo-speech-recognition");
      if (mod?.ExpoSpeechRecognitionModule?.requestPermissionsAsync) {
        askingPermissionRef.current = true;
        const { status } = await mod.ExpoSpeechRecognitionModule.requestPermissionsAsync()
          .finally(() => { askingPermissionRef.current = false; });
        if (isStale()) return;
        if (status !== "granted") {
          console.warn("[Voice] Microphone permission denied");
          conversationActiveRef.current = false;
          setIsListening(false);
          return;
        }
      }
    } catch {
      // Native module not available — continue with web fallback
    }
    if (isStale()) return;

    const SpeechRecognitionClass = getSpeechRecognition();
    if (!SpeechRecognitionClass) {
      console.warn("[Voice] No SpeechRecognition available on this platform");
      conversationActiveRef.current = false;
      setIsListening(false);
      return;
    }

    const rec = new SpeechRecognitionClass();
    rec.continuous      = true;
    rec.interimResults  = true;
    rec.lang            = "en-US";

    rec.onstart = () => {
      if (isStale()) return;
      setIsListening(true);
    };

    rec.onresult = (event: any) => {
      // Ignore results from a superseded instance, and never let audio
      // picked up while the AI is talking count as user speech.
      if (isStale() || isSpeakingRef.current) return;

      let interimTranscript = "";
      let newFinal = finalTranscriptRef.current;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          newFinal += result[0].transcript + " ";
        } else {
          interimTranscript += result[0].transcript;
        }
      }

      finalTranscriptRef.current = newFinal;
      const combined = (newFinal + interimTranscript).trim();
      setLiveTranscript(combined);
      if (combined && idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      paceMeterRef.current.heard(combined);

      // Reset silence timer on each new word
      _resetSilenceTimer(combined);
    };

    rec.onerror = (event: any) => {
      if (isStale()) return;
      const code = event?.error ?? "";
      recognitionRef.current = null;
      // 'no-speech' fires when nothing was heard — keep the conversation open
      // and just restart the capture instead of ending the session (unless
      // the AI is mid-response, in which case the speak effect will resume it).
      if (code === "no-speech" && conversationActiveRef.current && !isSpeakingRef.current) {
        startRecognitionInstance();
        return;
      }
      if (code !== "no-speech") {
        console.warn("[Voice] STT error:", code);
      }
      conversationActiveRef.current = false;
      setIsListening(false);
      setLiveTranscript("");
    };

    rec.onend = () => {
      if (isStale()) return;
      recognitionRef.current = null;
      // Only reached when the OS ends recognition on its own (e.g. timeout) —
      // intentional stops null this handler out first in _stopRecognition.
      if (!conversationActiveRef.current) return;
      const text = finalTranscriptRef.current.trim();
      if (text) {
        setIsListening(false);
        setLiveTranscript("");
        dispatchSendRef.current(text);
      } else if (!isSpeakingRef.current) {
        // Nothing was said before the OS ended the session — keep listening.
        startRecognitionInstance();
      }
    };

    recognitionRef.current = rec;
    rec.start();
  }, [_stopRecognition, _resetSilenceTimer]);

  // ── Start listening (mic button) ──────────────────────────────────────────
  const startListening = useCallback(async () => {
    endVoice(); // tapping the mic while Reviel is talking interrupts it
    conversationActiveRef.current = true;
    setIsListening(true);
    await startRecognitionInstance();
  }, [startRecognitionInstance]);

  // ── Cancel ────────────────────────────────────────────────────────────────
  const handleCancel = () => {
    endVoice();
    setMessage("");
  };

  // ── Manual text send ──────────────────────────────────────────────────────
  const handleSend = () => {
    const text = message.trim();
    if (!text || isLoading) return;
    endVoice(); // a typed message gets a silent reply
    setMessage("");
    setShowHistory(false);
    setTimeout(async () => {
      dispatch(clearIntelligenceError());
      const sessionId = await _ensureChatSession();
      dispatch(sendMessage({ message: text, user_id: user?.user_id ?? "anonymous", chat_session_id: sessionId }));
      setShowHistory(true);
    }, 300);
  };

  const handleRetry = () => {
    if (!pendingUserText || isLoading) return;
    dispatch(sendMessage({ message: pendingUserText, user_id: user?.user_id ?? "anonymous", chat_session_id: chatSessionId }));
  };

  const handleOptionPress = (opt: string) => {
    endVoice();
    dispatch(sendMessage({ message: opt, user_id: user?.user_id ?? "anonymous", chat_session_id: chatSessionId }));
  };

  // ── Exercise CTA ──────────────────────────────────────────────────────────
  const exerciseCTA: { Icon: IconComp; label: string; onPress: () => void } | null =
    hasMessages && lastResponse
      ? lastResponse.function === "breathingExercise"
        ? { Icon: Waves, label: `Start ${parseBreathingDuration(lastResponse.payload?.duration)}s breathing exercise`, onPress: () => onGoToBreathing(parseBreathingDuration(lastResponse.payload?.duration)) }
        : lastResponse.function === "groundingExercise"
          ? { Icon: RadioButton, label: "Start grounding exercise", onPress: onGoToGrounding }
          : lastResponse.function === "reachOutContact"
            ? { Icon: Users, label: "Reach out to someone", onPress: onGoToReachOut }
            : lastResponse.function === "reachOutVoiceNote"
              ? { Icon: Play, label: "Listen to a voice note", onPress: () => onGoToVoiceNotes(lastResponse.payload?.voiceNoteId) }
              : lastResponse.function === "perspectiveExercise"
                ? { Icon: Cube, label: "Start perspective exercise", onPress: onGoToPerspective }
                : lastResponse.function === "playMusic" && lastResponse.payload
                  ? {
                      Icon: MusicNotes,
                      label: lastResponse.payload?.title ? `Play "${lastResponse.payload.title}"` : "Play this track",
                      onPress: () => {
                        const payload = lastResponse.payload!;
                        console.log('[Reviel][music] playMusic CTA tapped, raw payload:', JSON.stringify(payload));
                        dispatch(logFunctionUsage({
                          functions: 'playMusic',
                          domain: 'music',
                          payload: { provider: payload.provider, title: payload.title, artist: payload.artist },
                          user_id: user?.user_id ?? 'anonymous',
                        }));
                        playFromPlayMusicPayload({
                          title: payload.title ?? '',
                          artist: payload.artist ?? '',
                          artwork_url: payload.artwork_url,
                          kind: payload.kind,
                          provider: payload.provider ?? '',
                          spotify_uri: payload.spotify_uri,
                        }).then(opened => {
                          if (!opened) {
                            console.warn('[Reviel][music] playMusic: nothing could be opened for', payload);
                            Alert.alert("Couldn't open that track", `We couldn't find a way to play "${payload.title}" — try opening ${payload.provider || 'your music app'} directly.`);
                          }
                        }).catch(err => {
                          console.warn('[Reviel][music] playMusic: unexpected error', err, payload);
                          Alert.alert("Couldn't open that track", `Something went wrong trying to play "${payload.title}".`);
                        });
                      },
                    }
                  : lastResponse.function === "planDay" && lastResponse.payload?.date
                    ? { Icon: CalendarBlank, label: "View your plan", onPress: onGoToPlanYourDay }
                    : COPING_FUNCTIONS.has(lastResponse.function)
                      ? { Icon: Heart, label: "Start coping exercise", onPress: onGoToCoping }
                      : null
      : null;

  // ── Orb recommendation ────────────────────────────────────────────────────
  // Leads with whatever REVIEL last suggested (same mapping as exerciseCTA
  // above, but available before any messages exist too), falling back to
  // breathing — matching the reference app's default.
  const recommendedKey: RegulationKey = !lastResponse
    ? "breathe"
    : lastResponse.function === "groundingExercise"
      ? "ground"
      : lastResponse.function === "reachOutContact"
        ? "reachout"
        : lastResponse.function === "perspectiveExercise"
          ? "perspective"
          : COPING_FUNCTIONS.has(lastResponse.function)
            ? "coping"
            : "breathe";
  const recommendedOption = REGULATION_OPTIONS.find(o => o.key === recommendedKey)!;
  const orbLabel = recommendedOption.key === "reachout" ? "Find someone steady" : `${recommendedOption.title} with me`;

  const handleRegulationSelect = (key: RegulationKey) => {
    setRegulationPickerOpen(false);
    endVoice();
    if (key === "breathe") onGoToBreathing(parseBreathingDuration(lastResponse?.payload?.duration));
    else if (key === "ground") onGoToGrounding();
    else if (key === "coping") onGoToCoping();
    else if (key === "perspective") onGoToPerspective();
    else onGoToReachOut();
  };

  const chatItems = [
    ...(exerciseCTA ? [{ type: "exercise_cta" as const, cta: exerciseCTA }] : []),
    ...(isLoading   ? [{ type: "loading" as const, userText: pendingUserText ?? undefined }] : []),
    ...(error && pendingUserText ? [{ type: "error" as const, userText: pendingUserText }] : []),
    ...(showHistory ? [...messages].reverse().map(msg => ({ type: "message" as const, data: msg })) : []),
  ];

  // ── Orb transitions ───────────────────────────────────────────────────────
  const orbOpacity   = useRef(new Animated.Value(1)).current;
  const labelOpacity = useRef(new Animated.Value(1)).current;
  const clearOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(orbOpacity,   { toValue: showChatContent ? 0 : 1, duration: showChatContent ? 500 : 700, delay: showChatContent ? 0 : 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(labelOpacity, { toValue: showChatContent ? 0 : 1, duration: showChatContent ? 350 : 550, delay: showChatContent ? 0 : 400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [showChatContent]);

  useEffect(() => {
    Animated.timing(clearOpacity, { toValue: hasMessages ? 1 : 0, duration: hasMessages ? 500 : 250, delay: hasMessages ? 600 : 0, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [hasMessages]);

  // ── Render ────────────────────────────────────────────────────────────────
  if (showNowPlaying) return <NowPlaying onClose={() => setShowNowPlaying(false)} />;

  return (
    <View style={[styles.container, {opacity: 1}]}>
      <View style={styles.nowPlayingWrap}>
        <NowPlayingBar onPress={() => { endVoice(); setShowNowPlaying(true); }} />
      </View>

      <View style={styles.knowsYouWrap}>
        <CampaignPresenceBar />
      </View>

      <View style={styles.mainContent}>

        {/* ── Empty state orb ────────────────────────────────────────────── */}
        {!showChatContent && (
          <Animated.View
            style={[styles.orbCenter, { opacity: orbOpacity }]}
            pointerEvents={isListening ? "none" : "box-none"}
          >
            {isListening ? (
              <Image
                source={{ uri: "https://revielappsassets.blob.core.windows.net/backgroundvideos/audio.gif" }}
                style={[styles.orbGif, { width: orbGifSize, height: orbGifSize }]}
                resizeMode="contain"
              />
            ) : (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Start a ${recommendedOption.title.toLowerCase()} exercise`}
                accessibilityHint="Opens a suggested exercise, or choose a different one"
                activeOpacity={0.8}
                onPress={() => setRegulationPickerOpen(true)}
                style={styles.orbTouchable}
              >
                <BroadcastingOrb orbSize={isTablet ? 32 : 22} />
              </TouchableOpacity>
            )}
            <Animated.Text style={[styles.label, { opacity: labelOpacity }]}>{orbLabel}</Animated.Text>
          </Animated.View>
        )}

        <RegulationPickerSheet
          visible={regulationPickerOpen}
          recommendedKey={recommendedKey}
          onSelect={handleRegulationSelect}
          onClose={() => setRegulationPickerOpen(false)}
        />

        {/* ── Clear button ───────────────────────────────────────────────── */}
        {showChatContent && (
          <Animated.View style={[styles.chatHeader, { opacity: clearOpacity }]} pointerEvents={hasMessages ? "auto" : "none"}>
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => { endVoice(); waitingTextRef.current = ""; dispatch(clearMessages()); dispatch(endChatSession()); }}
              activeOpacity={0.7}
            >
              <X size={14} color={colors.frostText} weight="regular" />
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* ── Chat list — stays visible while listening so the conversation
             never disappears behind a full-screen overlay ─────────────────── */}
        {showChatContent && (
          <FlatList
            data={chatItems}
            inverted
            keyExtractor={(item) => (item.type === "message" ? item.data.id : item.type)}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item, index }) => {
              if (item.type === "exercise_cta") {
                return (
                  <SlideIn>
                    <TouchableOpacity style={styles.breathingCTA} onPress={() => { endVoice(); item.cta.onPress(); }} activeOpacity={0.85}>
                      <item.cta.Icon size={18} color={colors.cloud} weight="regular" />
                      <Text style={styles.breathingCTAText}>{item.cta.label}</Text>
                      <CaretRight size={16} color={colors.frostText} weight="bold" />
                    </TouchableOpacity>
                  </SlideIn>
                );
              }
              if (item.type === "loading") return <PendingRow userText={item.userText} />;
              if (item.type === "error") {
                return (
                  <ErrorRow
                    userText={item.userText}
                    onRetry={handleRetry}
                    onDismiss={() => dispatch(clearIntelligenceError())}
                  />
                );
              }
              if (item.type !== "message") return null;
              const isLatest = exerciseCTA !== null ? index === 1 : index === 0;
              return (
                <View style={!isLatest ? styles.oldMessage : undefined}>
                  <MessageRow
                    message={item.data}
                    showOptions={isLatest}
                    onOptionPress={handleOptionPress}
                    onGoToHelp={onGoToHelp}
                    onGoToReachOut={onGoToReachOut}
                  />
                </View>
              );
            }}
          />
        )}

        {/* ── Listening / speaking indicator — a compact bar over the chat, not a
             full-screen overlay, so the conversation stays visible and the
             user can keep talking while reading it ────────────────────────── */}
        {(isListening || isSpeaking) && (
          <View style={styles.listeningBar} pointerEvents="box-none">
            <View style={styles.listeningPill}>
              <Image
                source={{ uri: "https://revielappsassets.blob.core.windows.net/backgroundvideos/audio.gif" }}
                style={styles.listeningGif}
                resizeMode="contain"
              />
              <View style={styles.listeningLabelRow}>
                <Text style={styles.listeningText}>{isSpeaking ? "Speaking" : "Listening"}</Text>
                <ListeningDots />
              </View>
              {liveTranscript.length > 0 && (
                <Text style={styles.listeningTranscript} numberOfLines={2}>
                  {liveTranscript}
                </Text>
              )}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={isSpeaking ? "Stop Reviel" : "Stop listening"} style={styles.listeningCancelBtn} onPress={handleCancel} activeOpacity={0.8}>
                <X size={16} color={colors.cloud} weight="regular" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* ── Input bar ──────────────────────────────────────────────────────── */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          placeholder="Take your time..."
          placeholderTextColor={colors.muted}
          value={message}
          onChangeText={setMessage}
          multiline
          onSubmitEditing={handleSend}
          returnKeyType="send"
          submitBehavior="blurAndSubmit"
        />
        <TouchableOpacity
          style={[styles.sendBtn, message.length > 0 && styles.sendBtnActive]}
          activeOpacity={0.8}
          onPress={handleSend}
        >
          <ArrowUp size={18} color={colors.paper} weight="bold" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.micBtn, isListening && styles.micBtnActive]}
          activeOpacity={0.8}
          onPress={isListening ? handleCancel : startListening}
        >
          <Microphone
            size={20}
            color={isListening ? colors.notificationInfo : colors.paper}
            weight={isListening ? "fill" : "regular"}
          />
        </TouchableOpacity>
      </View>

      <CampaignEntryPrompt />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  nowPlayingWrap: { marginHorizontal: 22, marginTop: 8 },
  knowsYouWrap: { paddingHorizontal: 22, zIndex: 2 },
  mainContent: { flex: 1 },

  // ── Empty state ──────────────────────────────────────────────────────────────
  orbCenter: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    alignItems: "center", justifyContent: "center",
  },
  orbGif: {
    width: 120,
    height: 120,
  },
  orbTouchable: {
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontFamily: Archivo.SemiBold, fontSize: 11, color: colors.paper,
    letterSpacing: 0.7, marginTop: 8, textTransform: "uppercase",
  },

  // ── Chat list ────────────────────────────────────────────────────────────────
  chatScroll: { flex: 1, marginHorizontal: 22, marginVertical: 16 },
  chatContent: { paddingTop: 24, paddingBottom: 12 },
  messageRow: { marginBottom: 32 },
  oldMessage: { opacity: 0.28 },

  userBubbleRow: { alignItems: "flex-end", marginBottom: 14 },
  userBubble: {
    backgroundColor: colors.glassSea,
    borderRadius: 18, borderWidth: 1,
    borderColor: colors.glassNavigationBorder,
    paddingHorizontal: 16, paddingVertical: 12, maxWidth: "88%",
  },
  userBubbleText: { color: colors.paper, fontFamily: Archivo.Regular, fontSize: 15, lineHeight: 22 },

  aiRow: { alignItems: "flex-start", paddingVertical: 8, paddingHorizontal: 4 },
  aiText: {
    color: colors.paper, fontSize: 17,
    fontFamily: Archivo.Regular, lineHeight: 25, maxWidth: "90%",
  },

  optionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  optionChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1, borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
  },
  optionText: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 13 },

  dayCompileForm: { marginTop: 14, gap: 8 },
  dayCompileOption: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16,
    borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
  },
  dayCompileOptionText: { flex: 1, color: colors.paper, fontFamily: Archivo.Medium, fontSize: 14 },
  radioCircle: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.glassBorder,
    alignItems: "center", justifyContent: "center",
  },
  radioCircleActive: { borderColor: colors.paper },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.paper },
  dayCompileNoteLabel: { marginTop: 4, color: colors.frostText, fontFamily: Archivo.Medium, fontSize: 12 },
  dayCompileNoteRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14,
    borderWidth: 1, borderColor: colors.glassSeaBorder,
  },
  dayCompileNoteInput: { flex: 1, color: colors.paper, fontFamily: Archivo.Regular, fontSize: 13 },
  dayCompileSend: { marginTop: 4, paddingVertical: 13, borderRadius: 18, alignItems: "center", backgroundColor: colors.paper },
  dayCompileSendDisabled: { opacity: 0.4 },
  dayCompileSendText: { color: colors.seaDeep, fontFamily: Archivo.SemiBold, fontSize: 14 },
  dayCompileSentText: { marginTop: 10, color: colors.mutedForeground, fontFamily: Archivo.Regular, fontSize: 13, fontStyle: "italic" },

  crisisCard: {
    marginTop: 12, padding: 16, borderRadius: 18, gap: 10,
    backgroundColor: "rgba(90, 20, 20, 0.88)",
  },
  crisisTitle: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 15 },
  crisisBody: { color: colors.paper, opacity: 0.88, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19 },
  crisisPrimaryBtn: { paddingVertical: 13, borderRadius: 18, alignItems: "center", backgroundColor: "#D94040" },
  crisisPrimaryBtnText: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 14 },
  crisisSecondaryBtn: { paddingVertical: 13, borderRadius: 18, alignItems: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.38)" },
  crisisSecondaryBtnText: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 14 },

  reactionRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 6 },
  reactionBtn: {
    minWidth: 36, minHeight: 36, borderRadius: 18,
    alignItems: "center", justifyContent: "center",
  },
  reactionError: { color: colors.notificationDanger, fontFamily: Archivo.Regular, fontSize: 12, marginTop: 2 },

  loadingDots: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.cloud },

  errorText: { color: colors.notificationDanger, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, marginBottom: 10 },
  errorActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  retryBtn: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 16, borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
  },
  retryBtnText: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 13 },
  dismissBtn: { padding: 4 },

  // ── Input bar ────────────────────────────────────────────────────────────────
  inputBar: {
    flexDirection: "row", alignItems: "center",
    marginHorizontal: 16, marginBottom: 10,
    backgroundColor: colors.glassSea,
    borderRadius: 24, borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === "ios" ? 10 : 4,
    gap: 8,
  },
  input: { flex: 1, fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper, maxHeight: 100 },
  sendBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.glassSeaStrong,
    borderWidth: 1, borderColor: colors.glassSeaBorder,
    alignItems: "center", justifyContent: "center",
  },
  sendBtnActive: { backgroundColor: colors.glassSeaStrong },
  micBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.glassSea,
    borderWidth: 1, borderColor: colors.glassSeaBorder,
    alignItems: "center", justifyContent: "center",
  },
  micBtnActive: { backgroundColor: colors.glassSeaStrong },

  // ── Clear button ─────────────────────────────────────────────────────────────
  chatHeader: {
    alignItems: "flex-end", paddingHorizontal: 18,
    paddingTop: 12, paddingBottom: 8,
  },
  clearBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.glass,
    borderWidth: 1, borderColor: colors.glassBorder,
    alignItems: "center", justifyContent: "center", padding: 6,
  },

  // ── Breathing CTA ────────────────────────────────────────────────────────────
  breathingCTA: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginBottom: 24, paddingHorizontal: 16, paddingVertical: 13,
    borderRadius: 16, backgroundColor: colors.frost,
    borderWidth: 1, borderColor: colors.frostBorder,
  },
  breathingCTAText: { flex: 1, fontFamily: Archivo.Medium, fontSize: 14, color: colors.cloud },

  // ── Listening bar — compact, floats above the chat instead of covering it ────
  listeningBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    zIndex: 100,
  },
  listeningPill: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 22,
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 10,
    backgroundColor: colors.glassSea,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
  },
  listeningGif: {
    width: 24,
    height: 24,
  },
  listeningLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  listeningText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.paper,
    letterSpacing: 0.3,
  },
  listeningDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  listeningDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.paper,
  },
  listeningTranscript: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontStyle: "italic",
    fontSize: 13,
    color: colors.cloud,
  },
  listeningCancelBtn: {
    marginLeft: "auto",
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.glass,
  },
});
