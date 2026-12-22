import type { Profile, Village } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { fetchProfiles, fetchVillages, invalidateReferenceCache, maybe, unwrap } from '../../SupabaseHelpers';

/** Columns written when a village is created or updated. */
export type VillageWriteRow = Pick<
  Village,
  'name' | 'taluka' | 'district' | 'state' | 'pincode' | 'assigned_channel_partner_id' | 'is_active'
>;

/**
 * Data access for villages: village list reads plus village administration
 * writes and the related farmer/channel-partner mapping updates.
 */
export function createLocationsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads all villages ordered by name. */
    async listVillageRows(): Promise<Village[]> {
      return fetchVillages(sb);
    },

    /** Reads all profiles (used to attach Channel Partner/agronomist details to villages). */
    async listProfileRows(): Promise<Profile[]> {
      return fetchProfiles(sb);
    },

    /** Reads agronomist-village assignment rows. */
    async listAgronomistVillageLinkRows(): Promise<{ agronomist_id: string; village_id: string }[]> {
      return unwrap<{ agronomist_id: string; village_id: string }[]>(
        sb.from('agronomist_villages').select('agronomist_id, village_id'),
      );
    },

    /** Reads id + village of every farmer (for village farmer counts). */
    async listFarmerVillageLinkRows(): Promise<{ id: string; village_id: string }[]> {
      return unwrap<{ id: string; village_id: string }[]>(sb.from('farmers').select('id, village_id'));
    },

    /** Reads id + village of every order (for village order counts). */
    async listOrderVillageLinkRows(): Promise<{ id: string; village_id: string | null }[]> {
      return unwrap<{ id: string; village_id: string | null }[]>(sb.from('orders').select('id, village_id'));
    },

    /** Loads one profile row by id (used to validate channel partners). */
    async findProfileById(profileId: string): Promise<Profile | null> {
      return maybe<Profile>(sb.from('profiles').select('*').eq('id', profileId).maybeSingle());
    },

    /** Inserts a new village and returns the saved row. */
    async insertVillageRow(row: VillageWriteRow): Promise<Village> {
      const saved = await unwrap<Village>(sb.from('villages').insert(row).select('*').single());
      invalidateReferenceCache(sb, 'villages');
      return saved;
    },

    /** Updates one village and returns the saved row. */
    async updateVillageRowById(villageId: string, row: VillageWriteRow): Promise<Village> {
      const saved = await unwrap<Village>(sb.from('villages').update(row).eq('id', villageId).select('*').single());
      invalidateReferenceCache(sb, 'villages');
      return saved;
    },

    /** Activates or deactivates a village. */
    async updateVillageActiveStatusById(villageId: string, isActive: boolean): Promise<void> {
      await unwrap(sb.from('villages').update({ is_active: isActive }).eq('id', villageId));
      invalidateReferenceCache(sb, 'villages');
    },

    /** Updates only the assigned channel partner of a village. */
    async updateVillageChannelPartnerById(villageId: string, channelPartnerId: string | null): Promise<void> {
      await unwrap(sb.from('villages').update({ assigned_channel_partner_id: channelPartnerId }).eq('id', villageId));
      invalidateReferenceCache(sb, 'villages');
    },

    /** Re-points every farmer in a village to the village's new channel partner. */
    async updateVillageFarmersChannelPartnerById(villageId: string, channelPartnerId: string | null): Promise<void> {
      await unwrap(sb.from('farmers').update({ channel_partner_id: channelPartnerId }).eq('village_id', villageId));
    },
  };
}

export type LocationsRepository = ReturnType<typeof createLocationsRepository>;
