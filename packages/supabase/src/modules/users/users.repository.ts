import type { AdminUserInput, Farmer, Profile } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { fetchAllRows, fetchProfiles, fetchVillages, invokeEdge, invalidateReferenceCache, maybe, unwrap } from '../../SupabaseHelpers';

/**
 * Data access for admin user management: profile/village/farmer reads, the
 * `admin-users` Edge Function, agronomist-village links and notifications.
 */
export function createUsersRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads every profile. */
    async listUserProfileRows(): Promise<Profile[]> {
      return fetchProfiles(sb);
    },

    /** Reads all villages ordered by name. */
    async listVillageRows() {
      return fetchVillages(sb);
    },

    /** Reads agronomist-village assignment rows. */
    async listAgronomistVillageLinkRows(): Promise<{ agronomist_id: string; village_id: string }[]> {
      return fetchAllRows<{ agronomist_id: string; village_id: string }>((from, to) =>
        sb.from('agronomist_villages').select('agronomist_id, village_id').range(from, to),
      );
    },

    /** Reads every farmer row (used for farmer-specific user metadata). */
    async listFarmerRows(): Promise<Farmer[]> {
      return fetchAllRows<Farmer>((from, to) => sb.from('farmers').select('*').order('id').range(from, to));
    },

    /** Creates a staff/farmer login + profile through the `admin-users` Edge Function. */
    async createUserViaAdminEdge(input: AdminUserInput): Promise<{ profile: Profile }> {
      const result = await invokeEdge<{ profile: Profile }>(sb, 'admin-users', { action: 'create', input });
      invalidateReferenceCache(sb, 'profiles');
      return result;
    },

    /** Loads one profile by id; null when missing. */
    async findUserProfileById(profileId: string): Promise<Profile | null> {
      return maybe<Profile>(sb.from('profiles').select('*').eq('id', profileId).maybeSingle());
    },

    /** Sets `profiles.is_active` for one profile. */
    async updateUserProfileActiveStatusById(profileId: string, isActive: boolean): Promise<void> {
      await unwrap(sb.from('profiles').update({ is_active: isActive }).eq('id', profileId));
      invalidateReferenceCache(sb, 'profiles');
    },

    /** Sets `farmers.is_active` for the farmer row linked to a profile. */
    async updateFarmerActiveStatusByProfileId(profileId: string, isActive: boolean): Promise<void> {
      await unwrap(sb.from('farmers').update({ is_active: isActive }).eq('profile_id', profileId));
    },

    /** Updates a user's profile/login via the `admin-users` Edge Function. */
    async updateUserViaAdminEdge(
      profileId: string,
      patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>>,
    ): Promise<void> {
      await invokeEdge<{ ok: boolean }>(sb, 'admin-users', { action: 'update', userId: profileId, patch });
      invalidateReferenceCache(sb, 'profiles');
    },

    /** Deletes all village assignments of an agronomist. */
    async deleteAgronomistVillageLinksById(agronomistId: string): Promise<void> {
      await unwrap(sb.from('agronomist_villages').delete().eq('agronomist_id', agronomistId));
    },

    /** Inserts village assignments for an agronomist. */
    async insertAgronomistVillageLinksById(agronomistId: string, villageIds: string[]): Promise<void> {
      await unwrap(
        sb.from('agronomist_villages').insert(villageIds.map((village_id) => ({ agronomist_id: agronomistId, village_id }))),
      );
    },

    /** Triggers visit-timetable generation for an agronomist (errors intentionally ignored). */
    async requestVisitTimetableViaRpc(agronomistId: string, startDate: string, days: number): Promise<void> {
      await sb.rpc('generate_visit_timetable', { p_agronomist_id: agronomistId, p_start_date: startDate, p_days: days });
    },

    /** Inserts an in-app notification for a profile (errors intentionally ignored). */
    async insertUserNotificationForProfileId(profileId: string, title: string, body: string, type: string): Promise<void> {
      await sb.from('notifications').insert({ profile_id: profileId, title, body, type });
    },
  };
}

export type UsersRepository = ReturnType<typeof createUsersRepository>;
