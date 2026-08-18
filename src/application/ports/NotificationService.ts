/**
 * Temporary Phase 0 notification boundary. No notifications are scheduled yet.
 */
export interface NotificationService {
  getStatus(): Promise<'unavailable'>;
}
