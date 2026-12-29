// Wrapper oficial do Expo Glass Effect (expo-glass-effect) com fallback BlurView (expo-blur)
// para iOS < 26 e Android, garantindo vidro fosco translúcido real em todas as plataformas.
import React from 'react';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';
import { GlassView, isLiquidGlassAvailable, type GlassStyle } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { useTheme } from '../context/ThemeContext';

interface Props extends ViewProps {
  glassStyle?: GlassStyle;
  interactive?: boolean;
  intensity?: number;
  children: React.ReactNode;
}

export function GlassSurface({
  glassStyle = 'regular',
  interactive = false,
  intensity,
  style,
  children,
  ...rest
}: Props) {
  const { isDark } = useTheme();
  const supportsLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const specularBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.72)';

  if (supportsLiquidGlass) {
    return (
      <GlassView
        glassEffectStyle={glassStyle}
        colorScheme={isDark ? 'dark' : 'light'}
        isInteractive={interactive}
        style={[{ borderColor: specularBorder }, style]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  const blurIntensity = intensity ?? (isDark ? 65 : 80);
  const tintOverlay = isDark ? 'rgba(17, 24, 39, 0.62)' : 'rgba(255, 255, 255, 0.68)';

  return (
    <View
      style={[
        styles.clipWrap,
        { borderColor: specularBorder },
        style,
      ]}
      {...rest}
    >
      <BlurView
        intensity={blurIntensity}
        tint={isDark ? 'dark' : 'light'}
        experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: tintOverlay },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  clipWrap: {
    overflow: 'hidden',
  },
});
