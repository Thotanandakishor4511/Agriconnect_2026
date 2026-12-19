import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProviders, RoleGate, colors } from '@agriconnect/mobile-ui';

/** Every screen except auth shares the signed-in farmer guard, including stack routes outside (tabs). */
function screenLayout({ route, children }: { route: { name: string }; children: React.ReactElement }) {
  if (route.name === 'login' || route.name === 'register') return children;
  return <RoleGate role="farmer">{children}</RoleGate>;
}

export default function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="dark" />
      <Stack screenLayout={screenLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </AppProviders>
  );
}
