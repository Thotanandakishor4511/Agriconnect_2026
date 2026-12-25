import type { AppNotification } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { unwrap } from '../../SupabaseHelpers';

/**
 * Data access for the `notifications` table (in-app notification inbox).
 */
export function createNotificationsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads a profile's newest notifications (bounded for fast inbox & badge loading). */
    async listNotificationRowsByProfileId(profileId: string, limit = 100): Promise<AppNotification[]> {
      return unwrap<AppNotification[]>(
        sb
          .from('notifications')
          .select('*')
          .eq('profile_id', profileId)
          .order('created_at', { ascending: false })
          .limit(limit),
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
