import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { updateProfile } from '../../../store/slices/authSlice';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

export default function EditProfileScreen({ goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const isLoading = useAppSelector(s => s.auth.isLoading);

  const [firstName, setFirstName] = useState(user?.first_name ?? '');
  const [lastName,  setLastName]  = useState(user?.last_name  ?? '');

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const initials = [firstName[0], lastName[0]].filter(Boolean).join('').toUpperCase() || '?';

  const handleSave = async () => {
    if (!firstName.trim()) {
      setModal({ visible: true, title: 'Error', message: 'First name is required', buttons: [{ label: 'OK' }] });
      return;
    }
    const result = await dispatch(updateProfile({
      first_name: firstName.trim(),
      last_name:  lastName.trim(),
    }));
    if (updateProfile.fulfilled.match(result)) {
      goBack();
    } else {
      setModal({
        visible: true,
        title: 'Error',
        message: (result.payload as string) ?? 'Failed to update profile',
        buttons: [{ label: 'OK' }],
      });
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <SettingsHeader title="Edit Profile" onBack={goBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Avatar */}
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={styles.name}>{[firstName, lastName].filter(Boolean).join(' ') || 'Your Name'}</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>

        {/* Personal Details */}
        <Text style={styles.sectionLabel}>PERSONAL DETAILS</Text>
        <View style={styles.card}>
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>First Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={firstName}
              onChangeText={setFirstName}
              placeholder="First name"
              placeholderTextColor="rgba(255,255,255,0.3)"
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>Last Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={lastName}
              onChangeText={setLastName}
              placeholder="Last name"
              placeholderTextColor="rgba(255,255,255,0.3)"
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>Email Address</Text>
            <Text style={styles.fieldReadOnly}>{user?.email}</Text>
            <Text style={styles.readOnlyHint}>Read only</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, isLoading && styles.saveBtnDisabled]}
          onPress={handleSave}
          activeOpacity={0.8}
          disabled={isLoading}
        >
          {isLoading
            ? <ActivityIndicator size="small" color="rgba(0,0,0,0.6)" />
            : <Text style={styles.saveBtnText}>Save Changes</Text>
          }
        </TouchableOpacity>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },

  avatarWrap: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 6,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  avatarText: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
  },
  name: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
  },
  email: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 1.2,
    marginBottom: 8,
    marginLeft: 4,
  },

  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 32,
    overflow: 'hidden',
  },
  fieldWrap: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  fieldLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  fieldInput: {
    fontSize: 15,
    fontWeight: '500',
    color: '#ffffff',
  },
  fieldReadOnly: {
    fontSize: 15,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.6)',
  },
  readOnlyHint: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.3)',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    marginHorizontal: 16,
  },

  saveBtn: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#08162A',
  },
});
