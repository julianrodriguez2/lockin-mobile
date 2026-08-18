/**
 * Temporary Phase 0 boundary. Phase 1 expands this into the shared restriction
 * contract; UI code will continue to depend on the application layer only.
 */
export interface AppRestrictionService {
  getStatus(): Promise<'unavailable'>;
}
