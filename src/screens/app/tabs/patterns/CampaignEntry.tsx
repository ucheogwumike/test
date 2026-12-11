import React from 'react';
import { Eye } from 'phosphor-react-native';
import { CampaignCard } from '../../../../features/campaigns/CampaignSurfaces';
import { useCampaigns } from '../../../../features/campaigns/useCampaigns';
import { go } from '../../../../features/campaigns/campaignNav';
import { GlassCard, SectionLabel, SettingsRow } from '../../settings/SettingsUI';

/**
 * The Patterns-tab campaign entry point: the live CampaignCard (ported from
 * the Replit export's Reflections tab, where it's "the first content ...
 * above the daily introduction and daily reflection") plus, when there is no
 * current week to show a card for, a single action into the real offer
 * flow — CampaignOfferScreen already knows whether a week can be started
 * right now and shows the right thing either way.
 */
export function CampaignEntry() {
  const { state, ready } = useCampaigns();
  const hasCurrent = ready && !!state.campaign;

  return (
    <>
      {hasCurrent ? <CampaignCard /> : (
        <>
          <SectionLabel>CAMPAIGNS</SectionLabel>
          <GlassCard>
            <SettingsRow
              label="Start a week"
              detail="A small, focused change to try"
              Icon={Eye}
              onPress={() => go('/campaign-offer')}
            />
          </GlassCard>
        </>
      )}
    </>
  );
}
