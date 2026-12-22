import type { MobileRole, Role } from './Types';

/** Route paths for the single mobile app. All route filenames are PascalCase. */
export const ROLE_DASHBOARD_ROUTES: Record<MobileRole, string> = {
  farmer: '/FarmerDashboard',
  agronomist: '/AgronomistDashboard',
  channel_partner: '/ChannelPartnerDashboard',
};

export function isMobileRole(role: Role | null | undefined): role is MobileRole {
  return role === 'farmer' || role === 'agronomist' || role === 'channel_partner';
}

export function dashboardRouteForRole(role: Role | null | undefined): string | null {
  return isMobileRole(role) ? ROLE_DASHBOARD_ROUTES[role] : null;
}

export function farmersRouteForRole(role: Role | null | undefined): string {
  if (role === 'agronomist') return '/AgronomistFarmers';
  if (role === 'channel_partner') return '/ChannelPartnerFarmers';
  return '/FarmerDashboard';
}

export function ordersRouteForRole(role: Role | null | undefined): string {
  if (role === 'agronomist') return '/Orders';
  if (role === 'channel_partner') return '/ChannelPartnerOrders';
  return '/FarmerOrders';
}

export function visitsRouteForRole(role: Role | null | undefined): string {
  if (role === 'agronomist') return '/AgronomistVisits';
  if (role === 'channel_partner') return '/Visits';
  return '/FarmerDashboard';
}

export function profileRouteForRole(role: Role | null | undefined): string {
  return role === 'farmer' ? '/FarmerProfile' : '/Profile';
}

export function marketRouteForRole(role: Role | null | undefined): string {
  return role === 'farmer' ? '/FarmerMarket' : '/Market';
}
