import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, ActivityIndicator, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Contacts from 'expo-contacts';
import type { ReachOutContact } from '../types/api';

interface Props {
  /** Called with the chosen person. */
  onSelect: (contact: ReachOutContact) => void;
  /** Dismiss without choosing. */
  onCancel: () => void;
  title?: string;
}

/**
 * Full-screen device-contacts list with search. Handles the permission request
 * itself and surfaces a settings link when access is denied. Shared by
 * onboarding and the Reach Out exercise so both pick contacts identically.
 */
export default function ContactPicker({ onSelect, onCancel, title = 'Choose a Contact' }: Props) {
  const [contacts, setContacts] = useState<Contacts.ExistingContact[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { status } = await Contacts.requestPermissionsAsync();
      if (cancelled) return;
      if (status !== 'granted') {
        setPermissionDenied(true);
        setLoading(false);
        return;
      }
      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
        sort: Contacts.SortTypes.FirstName,
      });
      if (cancelled) return;
      setContacts(data.filter(c => (c.phoneNumbers?.length ?? 0) > 0));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const filtered = contacts.filter(c =>
    (c.name ?? '').toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onCancel} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{title}</Text>
        <View style={styles.headerSpacer} />
      </View>

      {permissionDenied ? (
        <View style={styles.deniedWrap}>
          <Ionicons name="lock-closed-outline" size={28} color="rgba(255,180,80,0.8)" />
          <Text style={styles.deniedText}>
            Reviel needs access to your contacts to let you pick someone.
          </Text>
          <TouchableOpacity onPress={() => Linking.openSettings()} activeOpacity={0.7}>
            <Text style={styles.deniedLink}>Open Settings</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.searchRow}>
            <Ionicons name="search-outline" size={17} color="rgba(255,255,255,0.35)" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search contacts…"
              placeholderTextColor="rgba(255,255,255,0.3)"
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
            />
          </View>

          {loading ? (
            <ActivityIndicator style={{ marginTop: 40 }} size="small" color="rgba(255,255,255,0.55)" />
          ) : (
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {filtered.length === 0 ? (
                <Text style={styles.noResults}>No contacts found</Text>
              ) : (
                filtered.map(contact => (
                  <TouchableOpacity
                    key={contact.id}
                    style={styles.row}
                    onPress={() => onSelect({
                      name: contact.name ?? '',
                      phone: contact.phoneNumbers?.[0]?.number ?? '',
                    })}
                    activeOpacity={0.7}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{(contact.name ?? '?')[0].toUpperCase()}</Text>
                    </View>
                    <View style={styles.info}>
                      <Text style={styles.name}>{contact.name}</Text>
                      <Text style={styles.phone}>{contact.phoneNumbers?.[0]?.number ?? ''}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.2)" />
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#fff', letterSpacing: 0.2 },
  headerSpacer: { width: 38 },

  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 16, marginBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12,
  },
  searchInput: { flex: 1, fontSize: 15, color: '#fff' },

  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingBottom: 32 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  avatar: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '600', color: '#fff' },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '500', color: '#fff', marginBottom: 2 },
  phone: { fontSize: 13, color: 'rgba(255,255,255,0.45)' },
  noResults: {
    textAlign: 'center', color: 'rgba(255,255,255,0.35)', fontSize: 15, marginTop: 48,
  },

  deniedWrap: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 48, gap: 12 },
  deniedText: {
    fontSize: 15, color: 'rgba(255,255,255,0.6)', textAlign: 'center', lineHeight: 22,
  },
  deniedLink: {
    fontSize: 15, color: 'rgba(255,180,80,0.9)', textDecorationLine: 'underline',
  },
});
