import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { RoleGate, colors } from '@agriconnect/mobile-ui';

export default function TabsLayout() {
  return (
    <RoleGate role="agronomist">
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 62, paddingBottom: 8, paddingTop: 6 },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <Ionicons name="grid" size={size} color={color as string} /> }} />
        <Tabs.Screen name="farmers" options={{ title: 'Farmers', tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={color as string} /> }} />
        <Tabs.Screen name="visits" options={{ title: 'Visits', tabBarIcon: ({ color, size }) => <Ionicons name="navigate" size={size} color={color as string} /> }} />
        <Tabs.Screen name="queries" options={{ title: 'Queries', tabBarIcon: ({ color, size }) => <Ionicons name="help-buoy" size={size} color={color as string} /> }} />
        <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: ({ color, size }) => <Ionicons name="menu" size={size} color={color as string} /> }} />
      </Tabs>
    </RoleGate>
  );
}
