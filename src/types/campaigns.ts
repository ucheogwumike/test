import type { CampaignState } from '../lib/campaigns';

/** Fields the server adds on top of the plain CampaignState model (see the
 * campaigns API guide). The initial, pre-hydration state never carries
 * these — screens read them via optional chaining. */
export interface CampaignServerExtras {
  campaign_id: string | null;
  campaign_type: string | null;
  notification_type: string;
  campaignNotice: string;
  trialNotice: string;
  cancel: {
    provider: CampaignState['provider'];
    canCancelHere: boolean;
    manageUrl: string | null;
    endsAt: string | null;
  };
  goalOptions: number[];
  followUp: 'keep' | 'adjust' | 'observe';
  noteArrived: boolean;
  voiceNoteInvite: { url: string; expires_at: string } | null;
  shareInvite: { token: string; url: string; message: string } | null;
}

export type LiveCampaignState = CampaignState & CampaignServerExtras;

/** POST /api/campaign/v2/action's envelope — cancelFinish adds `step`/`manageUrl`
 * alongside the usual `data`. */
export interface CampaignActionResult {
  success: boolean;
  message?: string;
  data: LiveCampaignState | null;
  step?: 'done' | 'app_store';
  manageUrl?: string;
  endsAt?: string;
}
