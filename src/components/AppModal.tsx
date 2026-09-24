import React from 'react';
import {
  Modal, View, Text, TouchableOpacity, StyleSheet, Pressable,
} from 'react-native';
import colors from '../constants/colors';
import { CanelaText, Archivo } from '../constants/fonts';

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
    backgroundColor: colors.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  card: {
    width: '100%',
    backgroundColor: colors.ink,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    overflow: 'hidden',
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 18,
    color: colors.paper,
    textAlign: 'center',
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  message: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
    textAlign: 'center',
    paddingHorizontal: 20,
    paddingBottom: 24,
    lineHeight: 21,
  },
  btnRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.frostBorder,
  },
  btn: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDivider: {
    borderRightWidth: 1,
    borderRightColor: colors.frostBorder,
  },
  btnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 15,
    color: colors.paper,
  },
  btnTextCancel: {
    fontFamily: Archivo.Regular,
    color: colors.cloud,
  },
  btnTextDestructive: {
    color: colors.sand,
  },
});
