import type { AppNotification } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import type { NotificationsContract } from './notifications.contract';
import { createNotificationsRepository } from './notifications.repository';

/** Public notifications contract (`AgriApi['notifications']`). */
export type NotificationsService = NotificationsContract;

/**
 * Business operations for the in-app notification inbox.
 */
export function createNotificationsService(sb: AgriSupabaseClient): NotificationsService {
  const repo = createNotificationsRepository(sb);

  return {
    /** Lists one profile's notifications newest first. */
    async list(profileId): Promise<AppNotification[]> {
      return repo.listByProfile(profileId);
    },

    /** Marks a single notification read when `id` is given, otherwise marks all as read. */
    async markRead(profileId, id) {
      await repo.markRead(profileId, id);
    },
  };
}
