import React, { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Redirect, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { APP_NAME, ROLE_LABELS, type Role } from '@agriconnect/shared';
import { getApi, isDemoMode } from '@agriconnect/supabase';
import { useAuthStore, useCartStore } from './store';
import { Button, ToastHost } from './ui';
import { colors, radius, spacing, typography } from './theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => {
    const api = getApi();
    const boot = useAuthStore.getState().bootstrap;
    void boot();
    const unsubscribe = api.auth.onAuthStateChange((profile) => {
      const current = useAuthStore.getState().profile;
      if (!profile) useCartStore.getState().clear();
      if (profile?.id !== current?.id || profile?.is_active !== current?.is_active) {
        useAuthStore.getState().setProfile(profile);
      }
      if (!useAuthStore.getState().hydrated) useAuthStore.setState({ hydrated: true });
    });
    return unsubscribe;
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ToastHost>{children}</ToastHost>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function SplashLoading() {
  return (
    <View style={styles.splash}>
      <View style={styles.logo}>
        <Ionicons name="leaf" size={34} color={colors.white} />
      </View>
      <Text style={styles.brand}>{APP_NAME}</Text>
      <ActivityIndicator color={colors.primary} style={{ marginTop: 18 }} />
    </View>
  );
}

/**
 * Guards a screen or tab group: waits for auth hydration, redirects to /login when
 * signed out, and shows a friendly role-mismatch card when the wrong role is signed in.
 */
export function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  const profile = useAuthStore((s) => s.profile);
  const hydrated = useAuthStore((s) => s.hydrated);
  const [signingOut, setSigningOut] = useState(false);

  if (!hydrated) return <SplashLoading />;
  if (!profile) return <Redirect href={'/login' as Href} />;
  if (profile.role !== role) {
    return (
      <View style={styles.splash}>
        <View style={[styles.logo, { backgroundColor: colors.warning }]}>
          <Ionicons name="lock-closed" size={30} color={colors.white} />
        </View>
        <Text style={styles.brand}>Wrong app for this account</Text>
        <Text style={styles.mismatch}>
          You are signed in as {profile.full_name} ({ROLE_LABELS[profile.role]}). This app is for {ROLE_LABELS[role]}s only. Sign out and use the {ROLE_LABELS[role]} app{isDemoMode ? ' with the matching demo account' : ''}.
        </Text>
        <Button
          title="Sign out"
          icon="log-out-outline"
          loading={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await useAuthStore.getState().signOut();
            setSigningOut(false);
          }}
          style={{ marginTop: 18, alignSelf: 'center', minWidth: 180 }}
        />
      </View>
    );
  }
  return <>{children}</>;
}

/** Use inside a screen when a profile is guaranteed by RoleGate. */
export function useProfile(): NonNullable<ReturnType<typeof useAuthStore.getState>['profile']> {
  const profile = useAuthStore((s) => s.profile);
  if (!profile) throw new Error('useProfile must be used inside RoleGate');
  return profile;
}

/** Locks a tab to a particular role. */
export function RoleTabs({ role, children }: { role: Role; children: ReactNode }) {
  return <RoleGate role={role}>{children}</RoleGate>;
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  logo: { width: 72, height: 72, borderRadius: radius.xl, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  brand: { ...typography.h2, textAlign: 'center' },
  mismatch: { ...typography.body, color: colors.muted, textAlign: 'center', marginTop: 10, lineHeight: 20 },
});
