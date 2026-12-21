import type { Profile, Village, VillageRow } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { indexById } from '../../supabase-helpers';
import type { LocationsAdminContract, LocationsContract, VillageInput } from './locations.contract';
import { createLocationsRepository, type VillageWriteRow } from './locations.repository';

/** Village list methods inside the `locations` API group. */
export type LocationsListService = LocationsContract;

/** Village administration methods inside the `admin` API group. */
export type LocationsAdminService = LocationsAdminContract;

/** Complete locations feature contract returned to the composition root. */
export type LocationsService = {
  locations: LocationsListService;
  admin: LocationsAdminService;
};

/**
 * Business operations for villages: enriched village listing for all apps and
 * admin village maintenance (create/update, active flag, channel partner mapping).
 */
export function createLocationsService(sb: AgriSupabaseClient): LocationsService {
  const repo = createLocationsRepository(sb);

  const locations: LocationsListService = {
    /** Lists villages with channel partner, agronomists, farmer count and order count. */
    async listVillages(): Promise<VillageRow[]> {
      const [villages, profiles, links, farmers, orders] = await Promise.all([
        repo.listVillages(),
        repo.listProfiles(),
        repo.listAgronomistLinks(),
        repo.listFarmerVillageLinks(),
        repo.listOrderVillageLinks(),
      ]);
      const profileMap = indexById(profiles);
      return villages.map((v) => ({
        ...v,
        channel_partner: v.assigned_channel_partner_id ? profileMap.get(v.assigned_channel_partner_id) ?? null : null,
        agronomists: links
          .filter((l) => l.village_id === v.id)
          .map((l) => profileMap.get(l.agronomist_id))
          .filter((p): p is Profile => !!p),
        farmers_count: farmers.filter((f) => f.village_id === v.id).length,
        orders_count: orders.filter((o) => o.village_id === v.id).length,
      }));
    },
  };

  const admin: LocationsAdminService = {
    /** Trims and creates/updates a village after validating the assigned channel partner. */
    async saveVillage(input: VillageInput): Promise<Village> {
      const data: VillageWriteRow = {
        name: input.name.trim(),
        taluka: input.taluka.trim(),
        district: input.district.trim(),
        state: input.state.trim(),
        pincode: input.pincode.trim(),
        assigned_channel_partner_id: input.assigned_channel_partner_id || null,
        is_active: input.is_active ?? true,
      };
      if (data.assigned_channel_partner_id) {
        const cp = await repo.getProfile(data.assigned_channel_partner_id);
        if (!cp || cp.role !== 'channel_partner') throw new Error('Selected channel partner is invalid');
      }
      if (input.id) {
        return repo.updateVillage(input.id, data);
      }
      return repo.insertVillage(data);
    },

    /** Activates or deactivates a village. */
    async setVillageActive(villageId, isActive) {
      await repo.setVillageActive(villageId, isActive);
    },

    /** Assigns (or clears) a village's channel partner and re-maps its farmers to the same partner. */
    async assignVillageCp(villageId, cpId) {
      if (cpId) {
        const cp = await repo.getProfile(cpId);
        if (!cp || cp.role !== 'channel_partner') throw new Error('Selected channel partner is invalid');
      }
      await repo.updateVillageChannelPartner(villageId, cpId);
      await repo.updateVillageFarmersChannelPartner(villageId, cpId);
    },
  };

  return { locations, admin };
}
