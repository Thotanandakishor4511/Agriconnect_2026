import type { AdminDashboardData, AgronomistDashboardData, CpDashboardData, FarmerDashboardData } from '@agriconnect/shared';

/** Dashboard methods exposed as `AgriApi['dashboard']`. */
export interface DashboardContract {
  getFarmerDashboardByProfileId(profileId: string): Promise<FarmerDashboardData>;
  getChannelPartnerDashboardByProfileId(profileId: string): Promise<CpDashboardData>;
  getAgronomistDashboardByProfileId(profileId: string): Promise<AgronomistDashboardData>;
  getAdminDashboard(): Promise<AdminDashboardData>;
}
