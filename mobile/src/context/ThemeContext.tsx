import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DARK_COLORS, LIGHT_COLORS, type ColorPalette } from '../theme/tokens';
import type { ThemePreference } from '../types';

const THEME_KEY = 'bytea_finance_theme';

interface ThemeContextValue {
  preference: ThemePreference;
  isDark: boolean;
  colors: ColorPalette;
  setPreference: (next: ThemePreference) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'light',
  isDark: false,
  colors: LIGHT_COLORS,
  setPreference: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPrefState] = useState<ThemePreference>('light');

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY).then((val) => {
      if (val === 'light' || val === 'dark' || val === 'auto') {
        setPrefState(val);
      }
    });
  }, []);

  const setPreference = async (next: ThemePreference) => {
    setPrefState(next);
    await AsyncStorage.setItem(THEME_KEY, next);
  };

  const isDark = preference === 'dark' || (preference === 'auto' && systemScheme === 'dark');
  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;

  return (
    <ThemeContext.Provider value={{ preference, isDark, colors, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
