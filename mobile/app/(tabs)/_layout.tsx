import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/context/ThemeContext';

export default function TabsLayout() {
  const { user, ready } = useApp();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  if (ready && !user) {
    return <Redirect href="/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 60 + insets.bottom,
          paddingBottom: Math.max(8, insets.bottom),
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Início',
          tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={String(color || colors.muted)} />,
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Lançamentos',
          tabBarIcon: ({ color, size }) => <Ionicons name="list-outline" size={size} color={String(color || colors.muted)} />,
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: 'Lançar',
          tabBarIcon: ({ color, size }) => <Ionicons name="add-circle" size={size + 6} color={colors.accent} />,
        }}
      />
      <Tabs.Screen
        name="summaries"
        options={{
          title: 'Resumos',
          tabBarIcon: ({ color, size }) => <Ionicons name="bar-chart-outline" size={size} color={String(color || colors.muted)} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Ajustes',
          tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" size={size} color={String(color || colors.muted)} />,
        }}
      />
    </Tabs>
  );
}
