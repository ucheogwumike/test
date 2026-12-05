import { useCallback, useEffect, useRef } from 'react';
import { useAppSelector } from '../../hooks/useAppSelector';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import {
  hydrateCampaign, loadScenario as loadScenarioThunk, campaignAct, resetCampaign,
  deleteCampaign as deleteCampaignThunk, commitGoal as commitGoalThunk, scheduleCommitment as scheduleCommitmentThunk,
} from '../../store/slices/campaignSlice';
import {
  initialState as freshCampaignState,
  type CampaignAction, type CampaignSetup, type CampaignState, type Scenario,
} from '../../lib/campaigns';
import { go } from './campaignNav';

/**
 * Drop-in for the Replit export's `useCampaigns()` (features/campaigns/CampaignContext.tsx),
 * backed by Redux (campaignSlice.ts) instead of React Context — same shape,
 * so every ported screen/component calls it exactly as written. `preview` is
 * always true: see campaignSlice.ts for why there is no separate "live" path.
 */
export function useCampaigns() {
  const dispatch = useAppDispatch();
  const data = useAppSelector((s) => s.campaign.data);
  const ready = useAppSelector((s) => s.campaign.ready);
  const pending = useAppSelector((s) => s.campaign.pending);
  const error = useAppSelector((s) => s.campaign.error);
  const scenario = useAppSelector((s) => s.campaign.scenario);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!ready && !hydrated.current) { hydrated.current = true; dispatch(hydrateCampaign()); }
  }, [ready, dispatch]);

  const state: CampaignState = data ?? freshCampaignState();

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
  const loadScenario = useCallback((id: Scenario) => dispatch(loadScenarioThunk(id)).unwrap().then(() => undefined), [dispatch]);
  // There is no separate "live" state to return to yet (see campaignSlice.ts) —
  // this resets the local demo back to a clean slate, same spirit as the
  // export's exitPreview, just without a backend-backed account state behind it.
  const exitPreview = useCallback(() => dispatch(resetCampaign()).unwrap().then(() => undefined), [dispatch]);
  const refresh = useCallback(() => dispatch(hydrateCampaign()).unwrap().then(() => undefined), [dispatch]);

  // Marks the invite as sent and opens Voice Notes — the export split this
  // across a real reach-out-owner backend and CampaignContext; this app's
  // Reach Out feature doesn't share that model, so inviting someone is
  // simulated locally (dummy data) rather than generating a real link.
  const invitePerson = useCallback(async () => {
    const c = state.campaign;
    if (c?.kind !== 'people' || c.status !== 'active' || c.peoplePath !== 'voice') throw new Error('Open your current support campaign first.');
    await act({ type: 'invite', campaignId: c.id });
    go('/voice-notes');
  }, [state, act]);

  const openReachOut = useCallback(async () => {
    const c = state.campaign;
    if (c?.kind !== 'people' || c.status !== 'active' || c.peoplePath !== 'commitment') throw new Error('Open your current support campaign first.');
    go('/resources?start=reach-out&from=campaign');
  }, [state]);

  // Simplified: once invited, "Keep the note" is available without a real
  // voice-note-received check (see invitePerson's note above).
  const keepReceivedNote = useCallback(async () => {
    const c = state.campaign;
    if (!c || c.kind !== 'people' || c.peoplePath !== 'voice' || c.status !== 'active') throw new Error('This campaign is no longer active.');
    const next = await act({ type: 'keepNote', campaignId: c.id });
    if (next.campaign?.id !== c.id || !next.noteKept) throw new Error('This note was not added to your campaign. Please try again.');
  }, [state, act]);

  return {
    state, preview: true, scenario, ready, pending, error,
    // No real voice-note-received detection in this port (see invitePerson) —
    // the "Keep the note" action is reachable as soon as an invite was sent.
    noteReceived: !!state.campaign && state.campaign.kind === 'people' && state.campaign.peoplePath === 'voice' && state.noteInvited && !state.noteKept,
    act, loadScenario, exitPreview, refresh,
    commitGoal, scheduleCommitment, invitePerson, openReachOut, keepReceivedNote, deleteCampaign,
  };
}
