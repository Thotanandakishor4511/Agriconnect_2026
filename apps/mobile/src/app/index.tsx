import React from 'react';
import { Redirect, type Href } from 'expo-router';
import { MOBILE_ROLES, dashboardRouteForRole } from '@agriconnect/shared';
import { RoleGate, SplashLoading, useAuthStore } from '@agriconnect/mobile-ui';

function DashboardRedirect() {
  const profile = useAuthStore((s) => s.profile);
  const route = dashboardRouteForRole(profile?.role);
  if (!route) return <SplashLoading />;
  return <Redirect href={route as Href} />;
}

export default function Index() {
  const hydrated = useAuthStore((s) => s.hydrated);
  if (!hydrated) return <SplashLoading />;
  return (
    <RoleGate role={[...MOBILE_ROLES]}>
      <DashboardRedirect />
    </RoleGate>
  );
}
