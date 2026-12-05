import React, { useRef, useState } from 'react';
import { Eye } from 'phosphor-react-native';
import { CampaignCard } from '../../../../features/campaigns/CampaignSurfaces';
import { useCampaigns } from '../../../../features/campaigns/useCampaigns';
import { go, openCampaign } from '../../../../features/campaigns/campaignNav';
import type { Scenario } from '../../../../lib/campaigns';
import { GlassCard, SectionLabel, SettingsRow, RowDivider } from '../../settings/SettingsUI';

/**
 * The Patterns-tab campaign entry point: the live CampaignCard (ported from
 * the Replit export's Reflections tab, where it's "the first content ...
 * above the daily introduction and daily reflection" — see
 * docs/campaign-preview-guide.md) plus the "Try a campaign" triggers that
 * were a Settings-only section in that export, moved here per request.
 */
export function CampaignEntry() {
  const { state, ready, loadScenario } = useCampaigns();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const hasActiveOrOffered = ready && !!state.campaign;

  const trigger = async (id: Scenario) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await loadScenario(id); go('/presence'); }
    finally { lock.current = false; setBusy(false); }
  };

  return (
    <>
      {hasActiveOrOffered ? <CampaignCard /> : null}
      <SectionLabel>TRY A CAMPAIGN</SectionLabel>
      <GlassCard>
        <SettingsRow
          label="A little less late scrolling"
          detail="Starts fresh on Presence"
          Icon={Eye}
          onPress={busy ? undefined : () => trigger('day3')}
        />
        <RowDivider />
        <SettingsRow
          label="Time for your people"
          detail="Starts fresh on Presence"
          Icon={Eye}
          onPress={busy ? undefined : () => trigger('people')}
        />
        <RowDivider />
        <SettingsRow
          label="More moments"
          detail="Other timed examples"
          Icon={Eye}
          onPress={() => openCampaign('CampaignPreview')}
        />
      </GlassCard>
    </>
  );
}
