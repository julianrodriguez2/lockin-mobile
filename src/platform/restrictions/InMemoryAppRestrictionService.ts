import type { AppRestrictionService } from '../../application/ports/AppRestrictionService';

/**
 * Used until a platform-native restriction adapter is introduced in Phase 6/7.
 */
export class InMemoryAppRestrictionService implements AppRestrictionService {
  async getStatus(): Promise<'unavailable'> {
    return 'unavailable';
  }
}
