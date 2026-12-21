import type { FarmerDetail, FarmerListItem, Profile, RegisterFarmerInput, Season } from '@agriconnect/shared';

/** Filters accepted when listing farmers. */
export interface FarmerListParams {
  cpId?: string;
  agronomistId?: string;
  villageIds?: string[];
  search?: string;
  includeInactive?: boolean;
  /** Maximum rows to return. */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Farmer methods exposed as `AgriApi['farmers']`. */
export interface FarmersContract {
  getByProfile(profileId: string): Promise<FarmerListItem | null>;
  getById(farmerId: string): Promise<FarmerDetail | null>;
  list(params?: FarmerListParams): Promise<FarmerListItem[]>;
  register(input: RegisterFarmerInput, registeredBy?: Profile): Promise<FarmerDetail>;
  setActive(farmerId: string, isActive: boolean): Promise<void>;
  update(farmerId: string, patch: { address?: string; pincode?: string; village_id?: string }): Promise<void>;
}

/** Farmer-crop admin methods inside `AgriApi['admin']`. */
export interface FarmerCropsAdminContract {
  addFarmerCrop(farmerId: string, cropId: string, season: Season, year: number): Promise<void>;
  removeFarmerCrop(farmerId: string, cropId: string): Promise<void>;
}
