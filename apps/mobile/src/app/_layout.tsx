import React, { useEffect } from 'react';
import { Appearance, Platform } from 'react-native';
import { NavigationBar } from 'expo-navigation-bar';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setSupabaseAuthStorage } from '@agriconnect/supabase';
import { MOBILE_ROLES, type Role } from '@agriconnect/shared';
import { AppProviders, RoleGate, colors, useAppTheme, useThemeStore } from '@/ui';

// Persist the Supabase auth session on the device so login survives app restarts.
setSupabaseAuthStorage(AsyncStorage);

const STAFF_ROLES: Role[] = ['agronomist', 'channel_partner'];
const ALL_MOBILE_ROLES: Role[] = [...MOBILE_ROLES];

/** Role guards for the unified stack; group layouts still guard their own tab trees. */
const ROUTE_ROLES: Record<string, Role | Role[]> = {
  '(farmer)': 'farmer',
  '(agronomist)': 'agronomist',
  '(channel-partner)': 'channel_partner',
  CropDetails: 'farmer',
  EditProfile: 'farmer',
  Market: STAFF_ROLES,
  Orders: 'agronomist',
  Profile: STAFF_ROLES,
  FarmerDetails: STAFF_ROLES,
  RegisterFarmer: STAFF_ROLES,
  VisitDetails: STAFF_ROLES,
  Commissions: 'channel_partner',
  Attendance: 'agronomist',
  Visits: 'agronomist',
  Cart: ALL_MOBILE_ROLES,
  Checkout: ALL_MOBILE_ROLES,
  ProductDetails: ALL_MOBILE_ROLES,
  OrderDetails: ALL_MOBILE_ROLES,
  Queries: ALL_MOBILE_ROLES,
  Consultations: ALL_MOBILE_ROLES,
  Notifications: ALL_MOBILE_ROLES,
};

const PUBLIC_ROUTES = new Set(['Login', 'Register', 'index']);

function screenLayout({ route, children }: { route: { name: string }; children: React.ReactElement }) {
  if (PUBLIC_ROUTES.has(route.name)) return children;
  const allowed = ROUTE_ROLES[route.name] ?? ALL_MOBILE_ROLES;
  return <RoleGate role={allowed}>{children}</RoleGate>;
}

export default function RootLayout() {
  useEffect(() => {
    // Official Expo Color Themes guidance: listen to Appearance changes so
    // "System" reacts immediately when the device switches light/dark.
    useThemeStore.getState().setSystemScheme(Appearance.getColorScheme());
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      useThemeStore.getState().setSystemScheme(colorScheme ?? Appearance.getColorScheme());
    });
    // MIUI/Android skins sometimes suppress the Appearance broadcast while the
    // app is open; poll gently so "System" still follows the device setting.
    const poll = setInterval(() => {
      const current = Appearance.getColorScheme();
      if (current && current !== useThemeStore.getState().systemScheme) {
        useThemeStore.getState().setSystemScheme(current);
      }
    }, 2000);
    return () => { sub.remove(); clearInterval(poll); };
  }, []);

  const { dark, mode, system } = useAppTheme();
  useEffect(() => {
    // Official RN Appearance API: pass 'auto' to clear an earlier app-level
    // override and follow the OS again (otherwise a previous Light/Dark choice
    // sticks on MIUI even after selecting "System").
    Appearance.setColorScheme(mode === 'system' ? 'auto' : mode);
  }, [mode]);

  useEffect(() => {
    // JS-only Android system button color: 'dark' = dark buttons on light bar,
    // 'light' = light buttons on dark bar (matches expo-navigation-bar native source
    // and real Expo apps such as bna-ui templates).
    if (Platform.OS === 'android') NavigationBar.setStyle(dark ? 'light' : 'dark');
  }, [dark]);
  return (
    <AppProviders>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        key={`${mode}:${system ?? 'light'}`}
        screenLayout={screenLayout}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
      />
    </AppProviders>
  );
}
