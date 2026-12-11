import { useCallback, useEffect, useRef } from 'react';
import { AppState, Share } from 'react-native';
import { useAppSelector } from '../../hooks/useAppSelector';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import {
  hydrateCampaign, campaignAct,
  deleteCampaign as deleteCampaignThunk, commitGoal as commitGoalThunk, scheduleCommitment as scheduleCommitmentThunk,
} from '../../store/slices/campaignSlice';
import {
  initialState as freshCampaignState,
  type CampaignAction, type CampaignSetup, type CampaignState,
} from '../../lib/campaigns';
import type { LiveCampaignState } from '../../types/campaigns';
import { go } from './campaignNav';

/**
 * Drop-in for the Replit export's `useCampaigns()` (features/campaigns/CampaignContext.tsx),
 * backed by Redux (campaignSlice.ts) instead of React Context — same shape,
 * so every ported screen/component calls it exactly as written. Always the
 * real account state from the server.
 */
export function useCampaigns() {
  const dispatch = useAppDispatch();
  const data = useAppSelector((s) => s.campaign.data);
  const ready = useAppSelector((s) => s.campaign.ready);
  const pending = useAppSelector((s) => s.campaign.pending);
  const error = useAppSelector((s) => s.campaign.error);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!ready && !hydrated.current) { hydrated.current = true; dispatch(hydrateCampaign()); }
  }, [ready, dispatch]);

  // Guide: "On app open, and on return to the foreground" — re-sync the real
  // account state.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && hydrated.current) dispatch(hydrateCampaign());
    });
    return () => sub.remove();
  }, [dispatch]);

  const state: CampaignState & Partial<LiveCampaignState> = data ?? freshCampaignState();

  const act = useCallback((action: CampaignAction) => dispatch(campaignAct(action)).unwrap(), [dispatch]);
  const deleteCampaign = useCallback((campaignId: string) => dispatch(deleteCampaignThunk({ campaignId })).unwrap(), [dispatch]);
  const commitGoal = useCallback(
    (target: number, reminderTime: string | null, starting: boolean, setup?: CampaignSetup) =>
      dispatch(commitGoalThunk({ target, reminderTime, starting, setup })).unwrap().then(() => undefined),
    [dispatch],
  );
  const scheduleCommitment = useCallback(
    (text: string, dueAt: string, remindAt: string) =>
      dispatch(scheduleCommitmentThunk({ text, dueAt, remindAt })).unwrap().then(() => undefined),
    [dispatch],
  );
  const refresh = useCallback(() => dispatch(hydrateCampaign()).unwrap().then(() => undefined), [dispatch]);

  // Marks the invite as sent. The server returns a one-time link for someone
  // else to leave a private voice note at — hand it to the OS share sheet so
  // the user can actually send it.
  const invitePerson = useCallback(async () => {
    const c = state.campaign;
    if (c?.kind !== 'people' || c.status !== 'active' || c.peoplePath !== 'voice') throw new Error('Open your current support campaign first.');
    const next = await act({ type: 'invite', campaignId: c.id });
    if (!next.voiceNoteInvite?.url) throw new Error('Your invitation could not be created. Please try again.');
    await Share.share({ message: `Leave me a private voice note: ${next.voiceNoteInvite.url}`, url: next.voiceNoteInvite.url });
  }, [state, act]);

  const openReachOut = useCallback(async () => {
    const c = state.campaign;
    if (c?.kind !== 'people' || c.status !== 'active' || c.peoplePath !== 'commitment') throw new Error('Open your current support campaign first.');
    go('/resources?start=reach-out&from=campaign');
  }, [state]);

  const keepReceivedNote = useCallback(async () => {
    const c = state.campaign;
    if (!c || c.kind !== 'people' || c.peoplePath !== 'voice' || c.status !== 'active') throw new Error('This campaign is no longer active.');
    const next = await act({ type: 'keepNote', campaignId: c.id });
    if (next.campaign?.id !== c.id || !next.noteKept) throw new Error('This note was not added to your campaign. Please try again.');
  }, [state, act]);

  return {
    state, ready, pending, error,
    noteReceived: !!state.campaign && state.campaign.kind === 'people' && state.campaign.peoplePath === 'voice' &&
      !state.noteKept && !!state.noteArrived,
    act, refresh,
    commitGoal, scheduleCommitment, invitePerson, openReachOut, keepReceivedNote, deleteCampaign,
  };
}
