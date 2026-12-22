import type { AdminDashboardData, AgronomistDashboardData, ChannelPartnerDashboardData, FarmerDashboardData } from '@agriconnect/shared';

/** Dashboard methods exposed as `AgriApi['dashboard']`. */
export interface DashboardContract {
  getFarmerDashboardByProfileId(profileId: string): Promise<FarmerDashboardData>;
  getChannelPartnerDashboardByProfileId(profileId: string): Promise<ChannelPartnerDashboardData>;
  getAgronomistDashboardByProfileId(profileId: string): Promise<AgronomistDashboardData>;
  getAdminDashboard(): Promise<AdminDashboardData>;
}
