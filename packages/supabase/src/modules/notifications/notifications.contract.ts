import type { AppNotification } from '@agriconnect/shared';

/** Notification methods exposed as `AgriApi['notifications']`. */
export interface NotificationsContract {
  listNotificationsByProfileId(profileId: string): Promise<AppNotification[]>;
  markNotificationsReadByProfileId(profileId: string, id?: string): Promise<void>;
}
