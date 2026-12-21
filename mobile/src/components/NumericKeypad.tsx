// Teclado numerico 3x4 nativo minimalista (impede letras em campos monetarios).
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { RADIUS } from '../theme/tokens';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'BACK'];

export function NumericKeypad({ onKey }: { onKey: (key: string) => void }) {
  const { colors } = useTheme();

  return (
    <View style={styles.grid} accessibilityRole="none">
      {KEYS.map((k) => (
        <Pressable
          key={k}
          onPress={() => onKey(k)}
          accessibilityRole="button"
          accessibilityLabel={k === 'BACK' ? 'Apagar' : k === ',' ? 'Vírgula' : k}
          style={({ pressed }) => [
            styles.key,
            pressed && { backgroundColor: colors.surface2 },
          ]}
        >
          {k === 'BACK' ? (
            <Ionicons name="backspace-outline" size={24} color={colors.text} />
          ) : (
            <Text style={[styles.keyText, { color: colors.text }]}>{k}</Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 6,
  },
  key: {
    width: '32%',
    minHeight: 52,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 22,
    fontWeight: '600',
  },
});
