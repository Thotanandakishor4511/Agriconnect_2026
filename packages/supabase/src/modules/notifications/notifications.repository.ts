import type { AppNotification } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { unwrap } from '../../supabase-helpers';

/**
 * Data access for the `notifications` table (in-app notification inbox).
 */
export function createNotificationsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads a profile's notifications newest first. */
    async listNotificationRowsByProfileId(profileId: string): Promise<AppNotification[]> {
      return unwrap<AppNotification[]>(
        sb.from('notifications').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
      );
    },

    /** Marks one notification (or all of a profile's notifications) as read. */
    async updateNotificationsReadByProfileId(profileId: string, id?: string): Promise<void> {
      let q = sb.from('notifications').update({ is_read: true }).eq('profile_id', profileId);
      if (id) q = q.eq('id', id);
      await unwrap(q);
    },
  };
}

export type NotificationsRepository = ReturnType<typeof createNotificationsRepository>;
