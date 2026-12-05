import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../types/navigation';
import HomeScreen from '../screens/app/HomeScreen';
import NotificationRevealScreen from '../screens/app/NotificationRevealScreen';
import NotificationHistoryScreen from '../screens/app/NotificationHistoryScreen';
import WeeklyRecapScreen from '../screens/app/WeeklyRecapScreen';
import CampaignNavigator from './CampaignNavigator';

const Stack = createNativeStackNavigator<AppStackParamList>();

export default function AppNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}>
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="NotificationReveal" component={NotificationRevealScreen} />
      <Stack.Screen name="NotificationHistory" component={NotificationHistoryScreen} />
      <Stack.Screen
        name="WeeklyRecap"
        component={WeeklyRecapScreen}
        options={{ presentation: 'fullScreenModal', animation: 'fade' }}
      />
      <Stack.Screen
        name="Campaign"
        component={CampaignNavigator}
        options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
      />
    </Stack.Navigator>
  );
}
