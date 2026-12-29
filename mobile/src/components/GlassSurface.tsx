// Wrapper oficial do Expo Glass Effect (expo-glass-effect) com fallback coerente
// para plataformas sem suporte nativo (Android / iOS anterior / Web).
import React from 'react';
import { Platform, View, type ViewProps } from 'react-native';
import { GlassView, isLiquidGlassAvailable, type GlassStyle } from 'expo-glass-effect';
import { useTheme } from '../context/ThemeContext';

interface Props extends ViewProps {
  glassStyle?: GlassStyle;
  interactive?: boolean;
  children: React.ReactNode;
}

export function GlassSurface({
  glassStyle = 'regular',
  interactive = false,
  style,
  children,
  ...rest
}: Props) {
  const { isDark, colors } = useTheme();
  const supportsGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();

  if (supportsGlass) {
    return (
      <GlassView
        glassEffectStyle={glassStyle}
        colorScheme={isDark ? 'dark' : 'light'}
        isInteractive={interactive}
        style={style}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        {
          backgroundColor: colors.glassFallback,
          borderColor: colors.border,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
