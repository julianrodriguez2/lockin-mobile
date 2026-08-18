import { SystemClock } from '../domain/clock/SystemClock';
import { InMemorySqliteDriver } from '../persistence/sqlite/InMemorySqliteDriver';
import { InMemoryNotificationService } from '../platform/notifications/InMemoryNotificationService';
import { InMemoryAppRestrictionService } from '../platform/restrictions/InMemoryAppRestrictionService';

/**
 * The single composition point for application dependencies. Replace these
 * in-memory adapters with real persistence/native adapters in later phases.
 */
export function createRuntime() {
  return {
    clock: new SystemClock(),
    sqlite: new InMemorySqliteDriver(),
    restrictions: new InMemoryAppRestrictionService(),
    notifications: new InMemoryNotificationService(),
  };
}
