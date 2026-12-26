import {
  isCurrentSeason,
  normalizePhone,
  round2,
  seasonStart,
  type Farmer,
  type FarmerCrop,
  type FarmerListItem,
  type Order,
  type Profile,
  type RegisterFarmerInput,
  type Role,
  type Season,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { fetchAllRows, fetchInChunks, fetchProfilesByIds, fetchVillages, indexById, invokeEdge, invalidateReferenceCache, maybe, unwrap } from '../../SupabaseHelpers';

/**
 * Data access for farmers.
 *
 * Only this file reads/writes the `farmers` table and its related tables
 * (`farmer_crops`, `villages`, `profiles`, `notifications`, `agronomist_villages`),
 * and it calls the `mobile-auth` Edge Function to create a farmer login.
 * Business decisions (filters, permissions, messages) stay in `farmers.service.ts`.
 */
export function createFarmersRepository(sb: AgriSupabaseClient) {
  return {
    /**
     * Reads farmer rows with simple column filters pushed to Postgres.
     * Joined-field search, inactive-profile filtering, sorting and pagination
     * still happen in the service after enrichment.
     */
    async listFarmerRows(params: {
      channelPartnerId?: string;
      villageIds?: string[];
      agronomistVillageIds?: string[];
      includeInactive?: boolean;
    } = {}): Promise<Farmer[]> {
      let q = sb.from('farmers').select('*');
      if (params.channelPartnerId) q = q.eq('channel_partner_id', params.channelPartnerId);
      let villageIds: string[] | undefined = params.villageIds;
      if (params.agronomistVillageIds) {
        villageIds = villageIds
          ? villageIds.filter((id) => params.agronomistVillageIds!.includes(id))
          : params.agronomistVillageIds;
      }
      if (villageIds) {
        if (!villageIds.length) return [];
        q = q.in('village_id', villageIds);
      }
      if (!params.includeInactive) q = q.eq('is_active', true);
      return fetchAllRows<Farmer>((from, to) => q.order('created_at', { ascending: false }).range(from, to));
    },

    /** Returns the village ids assigned to one agronomist (from `agronomist_villages`). */
    async listVillageIdsByAgronomistId(agronomistId: string): Promise<string[]> {
      const rows = await unwrap<{ village_id: string }[]>(
        sb.from('agronomist_villages').select('village_id').eq('agronomist_id', agronomistId),
      );
      return rows.map((r) => r.village_id);
    },

    /** Loads one farmer row by farmer id. Returns null when no row exists. */
    async findFarmerById(farmerId: string): Promise<Farmer | null> {
      return maybe<Farmer>(sb.from('farmers').select('*').eq('id', farmerId).maybeSingle());
    },

    /** Loads one farmer row by the linked login profile id (used by the farmer app's own profile screen). */
    async findFarmerByProfileId(profileId: string): Promise<Farmer | null> {
      return maybe<Farmer>(sb.from('farmers').select('*').eq('profile_id', profileId).maybeSingle());
    },

    /** Returns the crop rows (crop, season, year) recorded for one farmer. */
    async listFarmerCropRowsByFarmerId(farmerId: string): Promise<Pick<FarmerCrop, 'crop_id' | 'season' | 'year'>[]> {
      return unwrap<Pick<FarmerCrop, 'crop_id' | 'season' | 'year'>[]>(
        sb.from('farmer_crops').select('crop_id, season, year').eq('farmer_id', farmerId),
      );
    },

    /** Returns id + name of every crop (used to show crop names inside farmer details). */
    async listCropIdNameRows(): Promise<{ id: string; name: string }[]> {
      return unwrap<{ id: string; name: string }[]>(sb.from('crops').select('id, name'));
    },

    /**
     * Registers a farmer and creates their Supabase Auth login through the
     * `mobile-auth` Edge Function (action `registerFarmerByStaff`).
     * Returns the new farmer id and profile id.
     */
    async registerFarmerByStaffViaEdge(input: RegisterFarmerInput): Promise<{ profile_id: string; farmer_id: string }> {
      const result = await invokeEdge<{ profile_id: string; farmer_id: string }>(sb, 'mobile-auth', {
        action: 'registerFarmerByStaff',
        full_name: input.full_name.trim(),
        phone: normalizePhone(input.phone),
        email: input.email?.trim() || null,
        village_id: input.village_id,
        address: input.address.trim(),
        pincode: input.pincode,
        photo_url: input.photo_url ?? null,
        crop_ids: input.crop_ids ?? [],
      });
      invalidateReferenceCache(sb, 'profiles');
      return result;
    },

    /** Returns the profile id linked to a farmer (needed to activate/deactivate their login). */
    async findProfileIdByFarmerId(farmerId: string): Promise<string | null> {
      const row = await maybe<{ profile_id: string }>(
        sb.from('farmers').select('profile_id').eq('id', farmerId).maybeSingle(),
      );
      return row?.profile_id ?? null;
    },

    /** Sets `farmers.is_active` for one farmer. */
    async updateFarmerActiveStatusById(farmerId: string, isActive: boolean): Promise<void> {
      await unwrap(sb.from('farmers').update({ is_active: isActive }).eq('id', farmerId));
    },

    /** Sets `profiles.is_active` for the farmer's login profile. */
    async updateProfileActiveStatusById(profileId: string, isActive: boolean): Promise<void> {
      await unwrap(sb.from('profiles').update({ is_active: isActive }).eq('id', profileId));
      invalidateReferenceCache(sb, 'profiles');
    },

    /** Inserts an in-app notification for the farmer's profile. */
    async insertFarmerNotificationForProfileId(
      profileId: string,
      notification: { title: string; body: string; type: 'registration' },
    ): Promise<void> {
      await unwrap(
        sb.from('notifications').insert({
          profile_id: profileId,
          title: notification.title,
          body: notification.body,
          type: notification.type,
        }),
      );
    },

    /** Returns the current village id of a farmer (used to detect a village change). */
    async findVillageIdByFarmerId(farmerId: string): Promise<string | null> {
      const row = await maybe<{ village_id: string }>(
        sb.from('farmers').select('village_id').eq('id', farmerId).maybeSingle(),
      );
      return row?.village_id ?? null;
    },

    /** Loads a village's assigned channel partner (used when a farmer moves to another village). */
    async findVillageChannelPartnerAssignmentById(
      villageId: string,
    ): Promise<{ id: string; assigned_channel_partner_id: string | null } | null> {
      return maybe<{ id: string; assigned_channel_partner_id: string | null }>(
        sb.from('villages').select('id, assigned_channel_partner_id').eq('id', villageId).maybeSingle(),
      );
    },

    /** Applies a partial update to the `farmers` row. */
    async updateFarmerDetailsById(
      farmerId: string,
      patch: { address?: string; pincode?: string; village_id?: string; channel_partner_id?: string | null },
    ): Promise<void> {
      await unwrap(sb.from('farmers').update(patch).eq('id', farmerId));
    },

    /** Checks whether a farmer already has that crop for the given season/year. */
    async farmerCropLinkExists(farmerId: string, cropId: string, season: Season, year: number): Promise<boolean> {
      const exists = await sb
        .from('farmer_crops')
        .select('crop_id')
        .eq('farmer_id', farmerId)
        .eq('crop_id', cropId)
        .eq('season', season)
        .eq('year', year)
        .limit(1);
      if (exists.error) throw new Error(exists.error.message);
      return !!(exists.data && exists.data.length);
    },

    /** Links a crop to a farmer for the given season/year. */
    async insertFarmerCropLink(farmerId: string, cropId: string, season: Season, year: number): Promise<void> {
      await unwrap(sb.from('farmer_crops').insert({ farmer_id: farmerId, crop_id: cropId, season, year }));
    },

    /** Removes a crop link from a farmer. */
    async deleteFarmerCropLink(farmerId: string, cropId: string, season?: Season, year?: number): Promise<void> {
      let q = sb.from('farmer_crops').delete().eq('farmer_id', farmerId).eq('crop_id', cropId);
      if (season) q = q.eq('season', season);
      if (year != null) q = q.eq('year', year);
      await unwrap(q);
    },

    /**
     * Attaches profile, village, Channel Partner/agronomist, lifetime spend and
     * current-season crops to raw farmer rows for display.
     */
    async enrichFarmerRows(farmers: Farmer[]): Promise<FarmerListItem[]> {
      if (!farmers.length) return [];
      const farmerIds = farmers.map((f) => f.id);
      const farmerVillageIds = Array.from(new Set(farmers.map((f) => f.village_id)));
      const [villages, orders, crops, agroLinks, allCrops] = await Promise.all([
        fetchVillages(sb),
        fetchInChunks(farmerIds, (chunk) =>
          unwrap<Pick<Order, 'id' | 'farmer_id' | 'channel_partner_id' | 'status' | 'total' | 'created_at'>[]>(
            sb
              .from('orders')
              .select('id, farmer_id, channel_partner_id, status, total, created_at')
              .in('farmer_id', chunk),
          ),
        ),
        fetchInChunks(farmerIds, (chunk) =>
          unwrap<FarmerCrop[]>(sb.from('farmer_crops').select('*').in('farmer_id', chunk)),
        ),
        fetchInChunks(farmerVillageIds, (chunk) =>
          unwrap<{ agronomist_id: string; village_id: string }[]>(
            sb.from('agronomist_villages').select('agronomist_id, village_id').in('village_id', chunk),
          ),
        ),
        unwrap<{ id: string; name: string }[]>(sb.from('crops').select('id, name')),
      ]);
      const villageMap = indexById(villages);
      const profileIds: (string | null | undefined)[] = [
        ...farmers.map((f) => f.profile_id),
        ...farmers.map((f) => f.channel_partner_id),
        ...farmers.map((f) => villageMap.get(f.village_id)?.assigned_channel_partner_id),
        ...agroLinks.map((av) => av.agronomist_id),
      ];
      const profiles = await fetchProfilesByIds(sb, profileIds);
      const profileMap = indexById(profiles);
      const cropMap = new Map(allCrops.map((c) => [c.id, c.name]));
      const start = seasonStart();

      return farmers.map((farmer) => {
        const profile = profileMap.get(farmer.profile_id) as Profile;
        const village = villageMap.get(farmer.village_id) ?? null;
        const channelPartnerId = village?.assigned_channel_partner_id ?? farmer.channel_partner_id;
        const agroId = agroLinks.find((av) => av.village_id === farmer.village_id)?.agronomist_id ?? null;
        const own = orders.filter(
          (o) => o.farmer_id === farmer.id && o.status !== 'cancelled' && o.status !== 'rejected',
        );
        const sorted = [...own].sort((a, b) => b.created_at.localeCompare(a.created_at));
        const cropNames = crops
          .filter((fc) => fc.farmer_id === farmer.id && isCurrentSeason(fc.season, fc.year))
          .map((fc) => cropMap.get(fc.crop_id))
          .filter((n): n is string => !!n);
        return {
          ...farmer,
          profile: profile ?? {
            id: farmer.profile_id,
            role: 'farmer' as Role,
            full_name: 'Unknown farmer',
            phone: '',
            email: null,
            avatar_url: null,
            is_active: farmer.is_active,
            language: 'en',
            created_at: farmer.created_at,
          },
          village,
          channel_partner: channelPartnerId ? profileMap.get(channelPartnerId) ?? null : null,
          agronomist: agroId ? profileMap.get(agroId) ?? null : null,
          total_orders: own.length,
          total_spent: round2(
            own
              .filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed' || o.status === 'payment_pending')
              .reduce((s, o) => s + Number(o.total), 0),
          ),
          last_order_at: sorted[0]?.created_at ?? null,
          ordered_this_season: own.some((o) => new Date(o.created_at) >= start),
          crops: Array.from(new Set(cropNames)),
        };
      });
    },
  };
}

export type FarmersRepository = ReturnType<typeof createFarmersRepository>;
