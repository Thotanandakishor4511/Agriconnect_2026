import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProviders, RoleGate, colors } from '@agriconnect/mobile-ui';

/** Every screen except auth shares the signed-in channel partner guard, including stack routes outside (tabs). */
function screenLayout({ route, children }: { route: { name: string }; children: React.ReactElement }) {
  if (route.name === 'login') return children;
  return <RoleGate role="channel_partner">{children}</RoleGate>;
}

export default function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="dark" />
      <Stack screenLayout={screenLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </AppProviders>
  );
}
