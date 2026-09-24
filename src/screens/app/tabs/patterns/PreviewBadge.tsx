import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import colors from '../../../../constants/colors';
import { Archivo } from '../../../../constants/fonts';

/**
 * Marks a chart whose data is still a stand-in (no backend history endpoint
 * yet — see the patterns-screen gap analysis) so it never reads as a real
 * claim about the person's own patterns.
 */
export function PreviewBadge() {
  return (
    <View style={styles.badge}>
      <Text style={styles.text}>PREVIEW</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  text: {
    fontFamily: Archivo.Bold,
    fontSize: 8,
    letterSpacing: 0.7,
    color: colors.frostText,
  },
});
