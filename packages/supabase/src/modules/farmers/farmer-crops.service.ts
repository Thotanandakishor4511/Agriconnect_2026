import type { Season } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import type { FarmerCropsAdminContract } from './farmers.contract';
import { createFarmersRepository } from './farmers.repository';

/** Farmer-crop admin methods inside `AgriApi['admin']`. */
export type FarmerCropsAdminService = FarmerCropsAdminContract;

/**
 * Business operations for manually linking/unlinking crops to a farmer for a season.
 */
export function createFarmerCropsAdminService(sb: AgriSupabaseClient): FarmerCropsAdminService {
  const repo = createFarmersRepository(sb);

  return {
    /** Adds a crop for a farmer/season/year; rejects duplicates with the same message as before. */
    async addCropToFarmerById(farmerId: string, cropId: string, season: Season, year: number) {
      const exists = await repo.farmerCropLinkExists(farmerId, cropId, season, year);
      if (exists) throw new Error('This crop is already added for the selected season');
      await repo.insertFarmerCropLink(farmerId, cropId, season, year);
    },

    /** Removes a crop from a farmer. */
    async removeCropFromFarmerById(farmerId: string, cropId: string, season?: Season, year?: number) {
      await repo.deleteFarmerCropLink(farmerId, cropId, season, year);
    },
  };
}
