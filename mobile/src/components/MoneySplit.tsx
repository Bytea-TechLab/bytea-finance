import React from 'react';
import { Text, type TextStyle } from 'react-native';
import { formatCents } from '../utils/money';

interface Props {
  cents: number;
  masked?: boolean;
  mainColor: string;
  centsColor: string;
  fontSize?: number;
  style?: TextStyle;
}

export function MoneySplit({
  cents,
  masked = false,
  mainColor,
  centsColor,
  fontSize = 30,
  style,
}: Props) {
  if (masked) {
    return (
      <Text style={[{ fontSize, fontWeight: '700', color: mainColor, letterSpacing: -0.8 }, style]}>
        R$ •••••
      </Text>
    );
  }
  const formatted = formatCents(cents);
  const idx = formatted.lastIndexOf(',');
  if (idx === -1) {
    return (
      <Text style={[{ fontSize, fontWeight: '700', color: mainColor, letterSpacing: -0.8 }, style]}>
        {formatted}
      </Text>
    );
  }
  return (
    <Text
      style={[
        { fontSize, fontWeight: '700', color: mainColor, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
        style,
      ]}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {formatted.slice(0, idx)}
      <Text style={{ color: centsColor, fontWeight: '500' }}>{formatted.slice(idx)}</Text>
    </Text>
  );
}
