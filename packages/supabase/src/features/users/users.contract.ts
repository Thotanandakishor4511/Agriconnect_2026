import type { AdminUserInput, Profile, Role, UserRow } from '@agriconnect/shared';

/** Admin user-management methods inside `AgriApi['admin']`. */
export interface UsersAdminContract {
  listUsers(role?: Role): Promise<UserRow[]>;
  createUser(input: AdminUserInput): Promise<Profile>;
  setUserActive(profileId: string, isActive: boolean): Promise<void>;
  updateUser(profileId: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>>): Promise<void>;
  setAgronomistVillages(agronomistId: string, villageIds: string[]): Promise<void>;
}
