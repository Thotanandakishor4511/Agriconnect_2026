import type { FarmerDetail, FarmerListItem, RegisterFarmerInput } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { lower, paginateRows } from '../../SupabaseHelpers';
import type { OrdersService } from '../orders/orders.service';
import type { FarmerListParams, FarmersContract } from './farmers.contract';
import { createFarmersRepository } from './farmers.repository';

export type FarmersService = FarmersContract;

/**
 * Business operations for farmers (the .NET Service / use-case layer).
 *
 * - Uses `farmers.repository.ts` for all database and Edge Function calls.
 * - Enriches rows into display models (`FarmerListItem`, `FarmerDetail`).
 * - Uses the orders service only for a farmer's recent orders on the detail screen.
 */
export function createFarmersService(sb: AgriSupabaseClient, orders: OrdersService): FarmersService {
  const repo = createFarmersRepository(sb);

  /**
   * Lists farmers, already enriched with profile, village, Channel Partner, agronomist, spend and crops.
   * Used by admin (includeInactive: true), Channel Partner app (channelPartnerId), agronomist app (agronomistId), and search.
   */
  async function listFarmers(params: FarmerListParams = {}): Promise<FarmerListItem[]> {
    const search = lower(params.search).trim();
    const agroVillageIds = params.agronomistId ? await repo.listVillageIdsByAgronomistId(params.agronomistId) : undefined;
    const rawFarmers = await repo.listFarmerRows({
      channelPartnerId: params.channelPartnerId,
      villageIds: params.villageIds,
      agronomistVillageIds: agroVillageIds,
      includeInactive: params.includeInactive,
    });
    const items = await repo.enrichFarmerRows(rawFarmers);
    const filtered = items
      .filter((f) => (params.includeInactive ? true : f.is_active && f.profile.is_active))
      .filter((f) => {
        if (!search) return true;
        return [f.profile.full_name, f.profile.phone, f.village?.name, f.village?.district]
          .map(lower)
          .join(' ')
          .includes(search);
      })
      .sort((a, b) => a.profile.full_name.localeCompare(b.profile.full_name));
    return paginateRows(filtered, params);
  }

  /**
   * Returns one farmer's full detail: profile, village, Channel Partner/agronomist, spend,
   * crops grown and the 10 most recent orders. Returns null when not found.
   * Used by the admin farmer page and staff farmer detail screens.
   */
  async function getFarmerById(farmerId: string): Promise<FarmerDetail | null> {
    const row = await repo.findFarmerById(farmerId);
    if (!row) return null;
    const [base] = await repo.enrichFarmerRows([row]);
    if (!base) return null;
    const [cropRows, crops, recentOrders] = await Promise.all([
      repo.listFarmerCropRowsByFarmerId(farmerId),
      repo.listCropIdNameRows(),
      orders.listOrders({ farmerId }),
    ]);
    const cropNames = new Map(crops.map((c) => [c.id, c.name]));
    return {
      ...base,
      crops_detail: cropRows.map((c) => ({
        crop_id: c.crop_id,
        name: cropNames.get(c.crop_id) ?? 'Unknown',
        season: c.season,
        year: c.year,
      })),
      recent_orders: recentOrders.slice(0, 10),
    };
  }

  /**
   * Returns the farmer linked to a logged-in farmer profile.
   * Used by the farmer app to resolve "my farmer record" from the session profile.
   */
  async function getFarmerByProfileId(profileId: string): Promise<FarmerListItem | null> {
    const row = await repo.findFarmerByProfileId(profileId);
    if (!row) return null;
    const [item] = await repo.enrichFarmerRows([row]);
    return item ?? null;
  }

  /**
   * Registers a farmer from the admin/staff side. The Edge Function creates the
   * Auth login + farmer row + crops; then the full farmer detail is returned.
   */
  async function registerFarmerByStaff(input: RegisterFarmerInput): Promise<FarmerDetail> {
    const raw = await repo.registerFarmerByStaffViaEdge(input);
    const detail = await getFarmerById(raw.farmer_id);
    if (!detail) throw new Error('Farmer was registered but could not be loaded');
    return detail;
  }

  /**
   * Activates or deactivates a farmer. Updates both the farmer row and the login
   * profile, then sends an in-app notification. Used by admin/Channel Partner/agronomist actions.
   */
  async function updateFarmerActiveStatusById(farmerId: string, isActive: boolean): Promise<void> {
    const profileId = await repo.findProfileIdByFarmerId(farmerId);
    if (!profileId) throw new Error('Farmer not found');
    await repo.updateFarmerActiveStatusById(farmerId, isActive);
    await repo.updateProfileActiveStatusById(profileId, isActive);
    await repo.insertFarmerNotificationForProfileId(profileId, {
      title: isActive ? 'Account reactivated' : 'Account deactivated',
      body: isActive
        ? 'Your farmer account has been reactivated by the branch.'
        : 'Your farmer account has been deactivated. Contact the branch for help.',
      type: 'registration',
    });
  }

  /**
   * Updates a farmer's address / pincode. If the village changes, the channel
   * partner is automatically re-mapped from the new village's assigned Channel Partner.
   */
  async function updateFarmerDetailsById(
    farmerId: string,
    patch: { address?: string; pincode?: string; village_id?: string },
  ): Promise<void> {
    const currentVillageId = await repo.findVillageIdByFarmerId(farmerId);
    if (!currentVillageId) throw new Error('Farmer not found');
    const update: { address?: string; pincode?: string; village_id?: string; channel_partner_id?: string | null } = {};
    if (patch.address !== undefined) update.address = patch.address;
    if (patch.pincode !== undefined) update.pincode = patch.pincode;
    if (patch.village_id && patch.village_id !== currentVillageId) {
      const village = await repo.findVillageChannelPartnerAssignmentById(patch.village_id);
      if (!village) throw new Error('Village not found');
      update.village_id = village.id;
      update.channel_partner_id = village.assigned_channel_partner_id;
    }
    if (Object.keys(update).length) {
      await repo.updateFarmerDetailsById(farmerId, update);
    }
  }

  return { listFarmers, getFarmerById, getFarmerByProfileId, registerFarmerByStaff, updateFarmerActiveStatusById, updateFarmerDetailsById };
}
