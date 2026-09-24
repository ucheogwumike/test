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
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { SectionLabel, RowDivider, styles as ui } from './SettingsUI';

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
      <GlassHeader title="Edit Profile" onBack={goBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Avatar */}
        <View style={ui.profileHero}>
          <View style={ui.largeAvatar}>
            <Text style={ui.largeAvatarText}>{initials}</Text>
          </View>
          <Text style={ui.profileHeroName}>{[firstName, lastName].filter(Boolean).join(' ') || 'Your Name'}</Text>
          <Text style={ui.profileHeroEmail}>{user?.email}</Text>
        </View>

        {/* Personal Details */}
        <SectionLabel>PERSONAL DETAILS</SectionLabel>
        <View style={ui.formStack}>
          <View style={ui.fieldGroup}>
            <Text style={ui.fieldLabel}>First Name</Text>
            <View style={ui.inputShell}>
              <TextInput
                style={ui.input}
                value={firstName}
                onChangeText={setFirstName}
                placeholder="First name"
                placeholderTextColor={colors.muted}
              />
            </View>
          </View>
          <View style={ui.fieldGroup}>
            <Text style={ui.fieldLabel}>Last Name</Text>
            <View style={ui.inputShell}>
              <TextInput
                style={ui.input}
                value={lastName}
                onChangeText={setLastName}
                placeholder="Last name"
                placeholderTextColor={colors.muted}
              />
            </View>
          </View>
          <View style={ui.fieldGroup}>
            <Text style={ui.fieldLabel}>Email Address</Text>
            <View style={[ui.inputShell, ui.inputShellReadOnly]}>
              <Text style={ui.input}>{user?.email}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[ui.primaryButton, isLoading && ui.primaryButtonDisabled]}
          onPress={handleSave}
          activeOpacity={0.8}
          disabled={isLoading}
        >
          {isLoading
            ? <ActivityIndicator size="small" color={colors.seaDeep} />
            : <Text style={ui.primaryButtonText}>Save Changes</Text>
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
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },
});
