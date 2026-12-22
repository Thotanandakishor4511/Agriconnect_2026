import type { AdminUserInput, Profile, Role, UserRow } from '@agriconnect/shared';

/** Admin user-management methods inside `AgriApi['admin']`. */
export interface UsersAdminContract {
  listUserProfiles(role?: Role): Promise<UserRow[]>;
  createStaffUser(input: AdminUserInput): Promise<Profile>;
  updateUserActiveStatusById(profileId: string, isActive: boolean): Promise<void>;
  updateUserProfileById(profileId: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>>): Promise<void>;
  assignVillagesToAgronomistById(agronomistId: string, villageIds: string[]): Promise<void>;
}
