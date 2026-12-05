import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { CampaignStackParamList } from '../types/navigation';
import {
  CampaignOfferScreen, CampaignStoryScreen, CampaignKnowsScreen, CampaignBillingScreen,
  CampaignCancelScreen, CampaignShareScreen, CampaignPreviewScreen, CampaignPreviewDetailsScreen,
} from '../features/campaigns/CampaignScreens';

// Mirrors the Replit export's `/campaign-*` Expo Router route group as one
// nested native-stack screen (see AppNavigator.tsx's "Campaign" entry) — each
// screen here is exactly the corresponding exported function from
// CampaignScreens.tsx, which already reads everything it needs from
// useCampaigns()/useRoute() rather than navigation props.
const Stack = createNativeStackNavigator<CampaignStackParamList>();

export default function CampaignNavigator() {
  return (
    <Stack.Navigator initialRouteName="CampaignPreview" screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}>
      <Stack.Screen name="CampaignOffer" component={CampaignOfferScreen} />
      <Stack.Screen name="CampaignStory" component={CampaignStoryScreen} />
      <Stack.Screen name="CampaignKnows" component={CampaignKnowsScreen} />
      <Stack.Screen name="CampaignBilling" component={CampaignBillingScreen} />
      <Stack.Screen name="CampaignCancel" component={CampaignCancelScreen} />
      <Stack.Screen name="CampaignShare" component={CampaignShareScreen} />
      <Stack.Screen name="CampaignPreview" component={CampaignPreviewScreen} />
      <Stack.Screen name="CampaignPreviewDetails" component={CampaignPreviewDetailsScreen} />
    </Stack.Navigator>
  );
}
