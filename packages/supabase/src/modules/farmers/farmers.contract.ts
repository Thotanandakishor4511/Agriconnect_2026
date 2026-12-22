import type { FarmerDetail, FarmerListItem, Profile, RegisterFarmerInput, Season } from '@agriconnect/shared';

/** Filters accepted when listing farmers. */
export interface FarmerListParams {
  channelPartnerId?: string;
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
  getFarmerByProfileId(profileId: string): Promise<FarmerListItem | null>;
  getFarmerById(farmerId: string): Promise<FarmerDetail | null>;
  listFarmers(params?: FarmerListParams): Promise<FarmerListItem[]>;
  registerFarmerByStaff(input: RegisterFarmerInput, registeredBy?: Profile): Promise<FarmerDetail>;
  updateFarmerActiveStatusById(farmerId: string, isActive: boolean): Promise<void>;
  updateFarmerDetailsById(farmerId: string, patch: { address?: string; pincode?: string; village_id?: string }): Promise<void>;
}

/** Farmer-crop admin methods inside `AgriApi['admin']`. */
export interface FarmerCropsAdminContract {
  addCropToFarmerById(farmerId: string, cropId: string, season: Season, year: number): Promise<void>;
  removeCropFromFarmerById(farmerId: string, cropId: string): Promise<void>;
}
