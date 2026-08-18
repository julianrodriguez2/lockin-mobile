/**
 * Time enters the domain through this port. Future session logic must depend on
 * this interface instead of directly reading the JavaScript runtime clock.
 */
export interface Clock {
  now(): Date;
}
