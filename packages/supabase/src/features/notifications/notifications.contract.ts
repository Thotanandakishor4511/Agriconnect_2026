import type { AppNotification } from '@agriconnect/shared';

/** Notification methods exposed as `AgriApi['notifications']`. */
export interface NotificationsContract {
  list(profileId: string): Promise<AppNotification[]>;
  markRead(profileId: string, id?: string): Promise<void>;
}
