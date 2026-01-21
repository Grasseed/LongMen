import { IconSymbol } from '@/components/ui/icon-symbol';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';
import i18n from '../../i18n';
import { useStore } from '../../store';

export default function TabLayout() {
  useStore((state) => state.settings.language);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#A855F7', // Purple-500 equivalent usually, adjusted for visibility
        tabBarInactiveTintColor: '#888',
        headerShown: false,
        tabBarStyle: {
          position: 'absolute',
          borderTopWidth: 0,
          elevation: 0,
          height: 60,
          backgroundColor: Platform.select({
            ios: 'transparent',
            android: 'rgba(20,20,30, 0.9)',
          }),
        },
        tabBarBackground: () => (
          Platform.OS === 'ios' ?
            <BlurView intensity={30} tint="dark" style={{ flex: 1 }} /> : null
        ),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: i18n.t('dashboard'),
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="chart.pie.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="wallets"
        options={{
          title: i18n.t('wallets'),
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="creditcard.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: i18n.t('settings'),
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="gearshape.fill" color={color} />,
        }}
      />
    </Tabs>
  );
}
