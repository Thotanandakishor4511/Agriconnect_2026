import React, { useEffect, useState, type ReactNode } from 'react';
import {ActivityIndicator, Text, View} from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Redirect, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  APP_NAME,
  ROLE_LABELS,
  dashboardRouteForRole,
  type Role,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import { BrandMark } from './brand';
import { useAuthStore, useCartStore } from './store';
import { Button, ToastHost } from './ui';
import { colors, defineStyles, radius, spacing, typography, useThemeStyles } from './theme';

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
    const unsubscribe = api.auth.subscribeToAuthStateChange((profile) => {
      const current = useAuthStore.getState().profile;
      if (!profile) {
        useCartStore.getState().clear();
        // Drop the previous account's cached queries so the next sign-in cannot see them.
        queryClient.clear();
      }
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

export function SplashLoading() {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={styles.splash}>
      <BrandMark size={72} />
      <Text style={[styles.brand, { color: colors.deepGreen }]}>{APP_NAME}</Text>
      <ActivityIndicator color={colors.olive} style={{ marginTop: 18 }} />
    </View>
  );
}

/**
 * Guards every signed-in screen: waits for auth hydration and redirects to the
 * unified /Login screen when no active profile is signed in.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const profile = useAuthStore((s) => s.profile);
  const hydrated = useAuthStore((s) => s.hydrated);

  if (!hydrated) return <SplashLoading />;
  if (!profile) return <Redirect href={'/Login' as Href} />;
  return <>{children}</>;
}

/**
 * Guards a screen or tab group for one or more roles. Signed-out users are sent
 * to /Login; signed-in users on the wrong dashboard get a card that links to
 * their own role dashboard instead of a dead end.
 */
export function RoleGate({ role, children }: { role: Role | Role[]; children: ReactNode }) {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const hydrated = useAuthStore((s) => s.hydrated);
  const [signingOut, setSigningOut] = useState(false);

  if (!hydrated) return <SplashLoading />;
  if (!profile) return <Redirect href={'/Login' as Href} />;

  const allowedRoles = Array.isArray(role) ? role : [role];
  if (!allowedRoles.includes(profile.role)) {
    const expected = allowedRoles.map((r) => ROLE_LABELS[r]).join(' or ');
    const dashboardRoute = dashboardRouteForRole(profile.role);
    const isAdmin = profile.role === 'admin';
    return (
      <View style={styles.splash}>
        <View style={[styles.logo, { backgroundColor: isAdmin ? colors.warning : colors.info }]}>
          <Ionicons name={isAdmin ? 'desktop-outline' : 'lock-closed'} size={30} color={colors.white} />
        </View>
        <Text style={styles.brand}>{isAdmin ? 'Admin account' : 'Use your role dashboard'}</Text>
        <Text style={styles.mismatch}>
          {isAdmin
            ? `You are signed in as ${profile.full_name} (Branch Admin). Branch Admin accounts use the Agri Connect Admin web portal, not the mobile app.`
            : `You are signed in as ${profile.full_name} (${ROLE_LABELS[profile.role]}). This screen is for ${expected}. Open your ${ROLE_LABELS[profile.role]} dashboard instead, or sign out to switch accounts.`}
        </Text>
        {dashboardRoute ? (
          <Button
            title={`Open ${ROLE_LABELS[profile.role]} dashboard`}
            icon="grid-outline"
            onPress={() => router.replace(dashboardRoute as Href)}
            style={{ marginTop: 18, alignSelf: 'stretch', maxWidth: 320 }}
          />
        ) : null}
        <Button
          title="Sign out"
          icon="log-out-outline"
          variant="secondary"
          loading={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await useAuthStore.getState().signOut();
            setSigningOut(false);
          }}
          style={{ marginTop: 10, alignSelf: 'stretch', maxWidth: 320 }}
        />
      </View>
    );
  }
  return <>{children}</>;
}

/** Use inside a screen when a profile is guaranteed by AuthGate/RoleGate. */
export function useProfile(): NonNullable<ReturnType<typeof useAuthStore.getState>['profile']> {
  const profile = useAuthStore((s) => s.profile);
  if (!profile) throw new Error('useProfile must be used inside AuthGate/RoleGate');
  return profile;
}

const makeStyles = defineStyles((c) => ({
  splash: {
    flex: 1,
    backgroundColor: c.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.xxl,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: radius.xl,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  brand: { ...typography.h2, textAlign: 'center' },
  mismatch: { ...typography.body, color: c.muted, textAlign: 'center', marginTop: 10, lineHeight: 20 },
}));
