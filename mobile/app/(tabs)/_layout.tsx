import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/context/ThemeContext';
import { GlassSurface } from '../../src/components/GlassSurface';
import { RADIUS } from '../../src/theme/tokens';

const TAB_META: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; isPrimary?: boolean }> = {
  dashboard: { label: 'Início', icon: 'home-outline' },
  transactions: { label: 'Lançamentos', icon: 'list-outline' },
  add: { label: 'Lançar', icon: 'add', isPrimary: true },
  summaries: { label: 'Resumos', icon: 'bar-chart-outline' },
  settings: { label: 'Ajustes', icon: 'settings-outline' },
};

interface TabBarRoute {
  key: string;
  name: string;
}

interface CustomTabBarProps {
  state: { index: number; routes: TabBarRoute[] };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: boolean }) => { defaultPrevented?: boolean };
    navigate: (name: string) => void;
  };
}

function SlidingPillTabBar({ state, navigateToTab, navigation }: CustomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  const count = state.routes.length;
  const innerWidth = Math.max(0, barWidth - 12);
  const slotWidth = count > 0 ? innerWidth / count : 0;

  useEffect(() => {
    if (slotWidth <= 0) return;
    Animated.spring(translateX, {
      toValue: state.index * slotWidth,
      useNativeDriver: true,
      tension: 145,
      friction: 16,
    }).start();
  }, [state.index, slotWidth, translateX]);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dockWrap,
        {
          paddingBottom: Math.max(10, insets.bottom),
        },
      ]}
    >
      <GlassSurface
        glassStyle="regular"
        interactive
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        style={styles.dock}
      >
        {slotWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingPill,
              {
                width: slotWidth,
                backgroundColor: colors.accent,
                transform: [{ translateX }],
              },
            ]}
          />
        ) : null}

        {state.routes.map((route, idx) => {
          const isFocused = state.index === idx;
          const meta = TAB_META[route.name] || { label: route.name, icon: 'ellipse-outline' as const };

          const onPress = () => {
            if (isFocused) return;
            if (typeof navigateToTab === 'function') {
              navigateToTab(route.key);
            } else if (navigation) {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              style={styles.tabItem}
            >
              {meta.isPrimary ? (
                <View
                  style={[
                    styles.primaryBadge,
                    {
                      backgroundColor: isFocused ? 'rgba(255,255,255,0.22)' : colors.ink,
                    },
                  ]}
                >
                  <Ionicons
                    name={meta.icon}
                    size={20}
                    color={isFocused ? '#ffffff' : colors.inkContrast}
                  />
                </View>
              ) : (
                <Ionicons
                  name={meta.icon}
                  size={20}
                  color={isFocused ? colors.accentContrast : colors.muted}
                />
              )}
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isFocused ? colors.accentContrast : colors.muted,
                    fontWeight: isFocused ? '700' : '500',
                  },
                ]}
                numberOfLines={1}
              >
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </GlassSurface>
    </View>
  );
}

export default function TabsLayout() {
  const { user, ready } = useApp();

  if (ready && !user) {
    return <Redirect href="/login" />;
  }

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <SlidingPillTabBar {...props} />}
    >
      <Tabs.Screen name="dashboard" />
      <Tabs.Screen name="transactions" />
      <Tabs.Screen name="add" />
      <Tabs.Screen name="summaries" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 6,
    backgroundColor: 'transparent',
  },
  dock: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 5,
    shadowColor: '#0D1117',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 12,
  },
  slidingPill: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: 6,
    borderRadius: RADIUS.pill,
    shadowColor: '#3D7BFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.38,
    shadowRadius: 10,
    elevation: 6,
  },
  tabItem: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 1,
  },
  primaryBadge: {
    width: 34,
    height: 24,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10,
  },
});
