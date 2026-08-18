import type { NotificationService } from '../../application/ports/NotificationService';

/**
 * Used until local notification adapters are introduced in Phase 5.
 */
export class InMemoryNotificationService implements NotificationService {
  async getStatus(): Promise<'unavailable'> {
    return 'unavailable';
  }
}
