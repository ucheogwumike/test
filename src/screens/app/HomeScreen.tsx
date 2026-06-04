import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Image,
  StyleSheet, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PresenceTab  from './tabs/PresenceTab';
import PatternsTab  from './tabs/PatternsTab';
import HistoryTab   from './tabs/HistoryTab';
import ResourcesTab from './tabs/ResourcesTab';
import EnvironmentDrawer from '../../../components/EnvironmentDrawer';

type Tab = 'Presence' | 'Patterns' | 'History' | 'Resources';

const TABS: { name: Tab; icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'Presence',  icon: 'radio-button-off-outline', iconActive: 'radio-button-on'   },
  { name: 'Patterns',  icon: 'pulse-outline',            iconActive: 'pulse'              },
  { name: 'History',   icon: 'time-outline',             iconActive: 'time'               },
  { name: 'Resources', icon: 'cube-outline',             iconActive: 'cube'               },
];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<Tab>('Presence');
  const [message, setMessage] = useState('');
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);

  const renderTab = () => {
    switch (activeTab) {
      case 'Presence':  return <PresenceTab />;
      case 'Patterns':  return <PatternsTab />;
      case 'History':   return <HistoryTab />;
      case 'Resources': return <ResourcesTab />;
    }
  };

  const HEADER_ACTIONS = [
    { icon: 'sunny-outline'         as keyof typeof Ionicons.glyphMap, label: 'Theme',         onPress: () => setThemeDrawerOpen(true) },
    { icon: 'notifications-outline' as keyof typeof Ionicons.glyphMap, label: 'Notification',  onPress: undefined },
    { icon: 'settings-outline'      as keyof typeof Ionicons.glyphMap, label: 'Settings',      onPress: undefined },
  ];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <Image
          source={require('../../../assets/Reviel.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <View style={styles.headerActions}>
          {HEADER_ACTIONS.map(({ icon, label, onPress }) => (
            <TouchableOpacity key={label} style={styles.headerBtn} activeOpacity={0.7} onPress={onPress}>
              <View style={styles.headerIconWrap}>
                <Ionicons name={icon} size={20} color="rgba(255,255,255,0.9)" />
              </View>
              <Text style={styles.headerBtnLabel}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* ── Tab content ────────────────────────────────────────────────── */}
      <View style={styles.content}>
        {renderTab()}
      </View>

      {/* ── Input bar ──────────────────────────────────────────────────── */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          placeholder="Take your time..."
          placeholderTextColor="rgba(255,255,255,0.5)"
          value={message}
          onChangeText={setMessage}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendBtn, message.length > 0 && styles.sendBtnActive]}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-up" size={18} color="#ffffff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.micBtn} activeOpacity={0.8}>
          <Ionicons name="mic-outline" size={20} color="rgba(255,255,255,0.85)" />
        </TouchableOpacity>
      </View>

      {/* ── Tab bar ────────────────────────────────────────────────────── */}
      <View style={[styles.tabBar, { paddingBottom: insets.bottom + 8 }]}>
        {TABS.map(({ name, icon, iconActive }) => {
          const active = activeTab === name;
          return (
            <TouchableOpacity
              key={name}
              style={styles.tabItem}
              onPress={() => setActiveTab(name)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={active ? iconActive : icon}
                size={24}
                color={active ? '#ffffff' : 'rgba(255,255,255,0.45)'}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <EnvironmentDrawer
        visible={themeDrawerOpen}
        onClose={() => setThemeDrawerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // ── Header ──────────────────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  logo: {
    width: 90,
    height: 44,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  headerBtn: {
    alignItems: 'center',
    gap: 4,
  },
  headerIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.2,
  },

  // ── Content ─────────────────────────────────────────────────────────────────
  content: {
    flex: 1,
  },

  // ── Input bar ───────────────────────────────────────────────────────────────
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 10 : 4,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#ffffff',
    maxHeight: 100,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Tab bar ─────────────────────────────────────────────────────────────────
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(8, 22, 42, 0.88)',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  tabLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.2,
  },
  tabLabelActive: {
    color: '#ffffff',
    fontWeight: '500',
  },
});
