import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { campaignsApi } from '../../api/campaigns';
import { useCampaigns } from './useCampaigns';
import { FloatingArt, Pearls, artFor } from './CampaignArt';
import { Sticker } from './CampaignScene';
import { CAMP } from './CampaignTheme';
import { H, Loading, P } from './CampaignKit';
import { Btn, CampaignFrame, ErrorLine, Glass, go, s, useRun } from './CampaignSurfaces';
import type { CampaignStackParamList } from '../../types/navigation';

type Resolved = { title: string; kind: string; message: string };

/**
 * Lands here from a friend's shared-week link (`https://.../w/<token>`), via
 * the deep-link handler in navigation/index.tsx. `GET /share/resolve` is
 * public, so this renders before anything about the account is known; the
 * accept step (`POST /share/accept`) only runs once useCampaigns() is backed
 * by a signed-in account, which is guaranteed here — the deep link only
 * reaches this screen once HomeScreen (signed-in only) has consumed it.
 */
export function CampaignShareInviteScreen() {
  const route = useRoute<RouteProp<CampaignStackParamList, 'CampaignShareInvite'>>();
  const token = route.params?.t;
  const { state, refresh } = useCampaigns();
  const { busy, message, run } = useRun();
  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (!token) { setResolveError('This invitation link is incomplete.'); return; }
    campaignsApi.shareResolve(token)
      .then(({ data }) => {
        if (data.data) setResolved(data.data);
        else setResolveError(data.message || 'This invitation is no longer available.');
      })
      .catch(() => setResolveError('This invitation is no longer available. It may have expired, or already been used.'));
  }, [token]);

  const accept = () => run(async () => {
    await campaignsApi.shareAccept(token!);
    await refresh();
  }, () => setAccepted(true));

  return (
    <CampaignFrame title="An invitation" testID="campaign-share-invite">
      {!resolved && !resolveError ? <Loading /> : resolveError ? (
        <Glass>
          <H>This invitation isn't available</H>
          <P dim>{resolveError}</P>
          <View style={{ marginTop: 12 }}><Btn kind="glass" label="Back to Presence" onPress={() => go('/presence', true)} /></View>
        </Glass>
      ) : accepted ? (
        <Glass>
          <H>You're in</H>
          <P dim>{state.campaign?.status === 'offered'
            ? 'This week is ready for you.'
            : 'This becomes your next offer — look out for it.'}</P>
          <View style={{ marginTop: 12, gap: 8 }}>
            {state.campaign?.status === 'offered' ? <Btn label="See this week" onPress={() => go('/campaign-offer', true)} /> : null}
            <Btn kind="glass" label="Back to Presence" onPress={() => go('/presence', true)} />
          </View>
        </Glass>
      ) : (
        <>
          <View style={{ alignItems: 'center', marginBottom: 6 }}>
            <FloatingArt kind={artFor(resolved!.kind)} size={150} emphasis={0.6} />
            <Pearls area={150} />
          </View>
          <Sticker label="You were invited" />
          <Text accessibilityRole="header" style={s.offerTitle}>{resolved!.title}</Text>
          <Text style={[s.lede, { color: CAMP.inkSoft }]}>{resolved!.message}</Text>
          <ErrorLine text={message} />
          <View style={{ gap: 4, marginTop: 24 }}>
            <Btn label="Accept the invitation" testID="share-invite-accept" disabled={busy} onPress={accept} />
            <Btn kind="quiet" label="Not now" disabled={busy} onPress={() => go('/presence', true)} />
          </View>
        </>
      )}
    </CampaignFrame>
  );
}
