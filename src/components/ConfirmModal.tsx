import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import colors from '../constants/colors';
import { CanelaText, Archivo } from '../constants/fonts';

export type ConfirmModalButton = {
  label: string;
  onPress?: () => void;
  /** 'cancel' — subtle/outlined. 'destructive' — warm danger color. 'default' — solid primary (the default if omitted). */
  variant?: 'default' | 'cancel' | 'destructive';
};

/** In-app replacement for Alert.alert — same shape (title, optional message,
 * a row of buttons), but themed to match the rest of the app instead of the
 * OS's native dialog. Dismissing the backdrop behaves like Alert's own
 * cancelable-by-default: it calls onRequestClose without running any
 * button's onPress. */
export default function ConfirmModal({
  visible,
  title,
  message,
  buttons,
  onRequestClose,
}: {
  visible: boolean;
  title: string;
  message?: string;
  buttons: ConfirmModalButton[];
  onRequestClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onRequestClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.buttonStack}>
            {buttons.map((btn, i) => (
              <TouchableOpacity
                key={i}
                accessibilityRole="button"
                activeOpacity={0.8}
                onPress={() => { onRequestClose(); btn.onPress?.(); }}
                style={[
                  styles.button,
                  btn.variant === 'cancel' && styles.buttonCancel,
                  btn.variant === 'destructive' && styles.buttonDestructive,
                ]}
              >
                <Text
                  style={[
                    styles.buttonLabel,
                    btn.variant === 'cancel' && styles.buttonLabelCancel,
                    btn.variant === 'destructive' && styles.buttonLabelDestructive,
                  ]}
                >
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
    backgroundColor: 'rgba(8,16,22,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    paddingVertical: 22,
    paddingHorizontal: 20,
    backgroundColor: colors.seaDeep,
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 19,
    lineHeight: 25,
    color: colors.paper,
    textAlign: 'center',
  },
  message: {
    marginTop: 8,
    fontFamily: Archivo.Regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.cloud,
    textAlign: 'center',
  },
  buttonStack: { marginTop: 20, gap: 10 },
  button: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
  },
  buttonCancel: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  buttonDestructive: {
    backgroundColor: colors.notificationDangerSurface,
  },
  buttonLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.ink,
  },
  buttonLabelCancel: {
    color: colors.paper,
    fontFamily: Archivo.Medium,
  },
  buttonLabelDestructive: {
    color: colors.notificationDanger,
  },
});
