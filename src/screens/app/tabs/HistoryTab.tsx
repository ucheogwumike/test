import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function HistoryTab() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>History</Text>
      <Text style={styles.sub}>Your conversation history will appear here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  title: { fontSize: 24, fontWeight: '700', color: '#ffffff', marginBottom: 10 },
  sub: { fontSize: 15, color: 'rgba(255,255,255,0.6)', textAlign: 'center' },
});
