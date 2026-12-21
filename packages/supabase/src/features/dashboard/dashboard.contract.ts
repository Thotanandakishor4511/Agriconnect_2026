import type { AdminDashboardData, AgronomistDashboardData, CpDashboardData, FarmerDashboardData } from '@agriconnect/shared';

/** Dashboard methods exposed as `AgriApi['dashboard']`. */
export interface DashboardContract {
  farmer(profileId: string): Promise<FarmerDashboardData>;
  cp(profileId: string): Promise<CpDashboardData>;
  agronomist(profileId: string): Promise<AgronomistDashboardData>;
  admin(): Promise<AdminDashboardData>;
}
