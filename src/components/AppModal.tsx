import React from 'react';
import {
  Modal, View, Text, TouchableOpacity, StyleSheet, Pressable,
} from 'react-native';

export interface ModalButton {
  label: string;
  onPress?: () => void;
  destructive?: boolean;
  cancel?: boolean;
}

interface Props {
  visible: boolean;
  title: string;
  message: string;
  buttons: ModalButton[];
  onDismiss: () => void;
}

export default function AppModal({ visible, title, message, buttons, onDismiss }: Props) {
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss}>
        <Pressable style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.btnRow}>
            {buttons.map((btn, i) => (
              <TouchableOpacity
                key={i}
                style={[styles.btn, i < buttons.length - 1 && styles.btnDivider]}
                onPress={() => { onDismiss(); btn.onPress?.(); }}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.btnText,
                  btn.cancel && styles.btnTextCancel,
                  btn.destructive && styles.btnTextDestructive,
                ]}>
                  {btn.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  card: {
    width: '100%',
    backgroundColor: '#111d35',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  message: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    paddingHorizontal: 20,
    paddingBottom: 24,
    lineHeight: 20,
  },
  btnRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  btn: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDivider: {
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.1)',
  },
  btnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  btnTextCancel: {
    color: 'rgba(255,255,255,0.5)',
    fontWeight: '400',
  },
  btnTextDestructive: {
    color: '#ff6464',
  },
});
