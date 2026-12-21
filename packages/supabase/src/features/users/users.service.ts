import { MAX_VILLAGES_PER_AGRONOMIST, toDateKey, type AdminUserInput, type Profile, type Role, type UserRow, type Village } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { indexById } from '../../supabase-helpers';
import type { UsersAdminContract } from './users.contract';
import { createUsersRepository } from './users.repository';

/** Admin user-management methods inside `AgriApi['admin']`. */
export type UsersAdminService = UsersAdminContract;

/**
 * Business operations for admin user management: enriched user list, user
 * creation/update via Edge Function, activation and agronomist village mapping.
 */
export function createUsersService(sb: AgriSupabaseClient): UsersAdminService {
  const repo = createUsersRepository(sb);

  /** Lists profiles with their villages/meta, filtered by role and sorted by role then name. */
  async function listUsers(role?: Role): Promise<UserRow[]> {
    const order: Record<Role, number> = { admin: 0, channel_partner: 1, agronomist: 2, farmer: 3 };
    const [profiles, villages, links, farmers] = await Promise.all([
      repo.listProfiles(),
      repo.listVillages(),
      repo.listAgronomistLinks(),
      repo.listFarmers(),
    ]);
    const villageMap = indexById(villages);
    return profiles
      .filter((p) => (role ? p.role === role : true))
      .map((p) => {
        const villagesForUser =
          p.role === 'channel_partner'
            ? villages.filter((v) => v.assigned_channel_partner_id === p.id).map((v) => ({ id: v.id, name: v.name }))
            : p.role === 'agronomist'
              ? links
                  .filter((l) => l.agronomist_id === p.id)
                  .map((l) => villageMap.get(l.village_id))
                  .filter((v): v is Village => !!v)
                  .map((v) => ({ id: v.id, name: v.name }))
              : [];
        const farmer = p.role === 'farmer' ? farmers.find((f) => f.profile_id === p.id) : undefined;
        return {
          ...p,
          villages: villagesForUser,
          meta: farmer ? `Farmer · ${villageMap.get(farmer.village_id)?.name ?? '—'}` : undefined,
        };
      })
      .sort((a, b) => order[a.role] - order[b.role] || a.full_name.localeCompare(b.full_name));
  }

  /** Creates a user via the `admin-users` Edge Function (service-role provisioning). */
  async function createUser(input: AdminUserInput): Promise<Profile> {
    // Provisioned through the admin-users Edge Function because creating a
    // Supabase Auth login requires the service role (and the caller's JWT is
    // verified + checked for the admin role server-side).
    const result = await repo.createUserViaEdge(input);
    if (!result?.profile) throw new Error('User was created but the profile could not be loaded');
    return result.profile;
  }

  /** Activates/deactivates a user; admin accounts cannot be deactivated and farmers update both rows. */
  async function setUserActive(profileId: string, isActive: boolean): Promise<void> {
    const profile = await repo.getProfile(profileId);
    if (!profile) throw new Error('User profile not found');
    if (profile.role === 'admin') throw new Error('Admin accounts cannot be deactivated');
    await repo.setProfileActive(profileId, isActive);
    if (profile.role === 'farmer') {
      await repo.setFarmerActiveByProfile(profileId, isActive);
    }
  }

  /** Updates profile fields via the `admin-users` Edge Function so auth email stays in sync. */
  async function updateUser(profileId: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>>): Promise<void> {
    // Runs server-side so the Supabase Auth login email stays in sync with the
    // profile (service-role admin API) and validation is shared.
    await repo.updateUserViaEdge(profileId, patch);
  }

  /** Replaces an agronomist's village list (validated) and triggers timetable generation + notification. */
  async function setAgronomistVillages(agronomistId: string, villageIds: string[]): Promise<void> {
    const agro = await repo.getProfile(agronomistId);
    if (!agro || agro.role !== 'agronomist') throw new Error('Selected user is not an agronomist');
    const unique = Array.from(new Set(villageIds));
    if (unique.length > MAX_VILLAGES_PER_AGRONOMIST) {
      throw new Error(`An agronomist can supervise at most ${MAX_VILLAGES_PER_AGRONOMIST} villages`);
    }
    const villages = await repo.listVillages();
    for (const vid of unique) {
      if (!villages.some((v) => v.id === vid)) throw new Error('One of the selected villages does not exist');
    }
    await repo.deleteAgronomistVillages(agronomistId);
    if (unique.length) {
      await repo.insertAgronomistVillages(agronomistId, unique);
      await repo.requestTimetable(agronomistId, toDateKey(), 14);
    }
    await repo.insertNotification(
      agronomistId,
      'Villages assigned',
      `You are now supervising ${unique.length} village(s). Your visit timetable has been updated.`,
      'visit',
    );
  }

  return { listUsers, createUser, setUserActive, updateUser, setAgronomistVillages };
}
