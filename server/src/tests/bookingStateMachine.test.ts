import { describe, expect, it } from 'vitest';
import {
  assertCustomerCutoffPolicy,
  validateBookingTransition,
} from '../services/bookingStateMachine';

describe('Booking Lifecycle State Machine & Policies', () => {
  it('allows valid state transitions for authorized roles', () => {
    expect(() => validateBookingTransition('PENDING', 'CONFIRMED', 'CUSTOMER')).not.toThrow();
    expect(() => validateBookingTransition('PENDING', 'CANCELLED', 'SYSTEM')).not.toThrow();
    expect(() => validateBookingTransition('CONFIRMED', 'COMPLETED', 'PROVIDER')).not.toThrow();
    expect(() => validateBookingTransition('CONFIRMED', 'NO_SHOW', 'PROVIDER')).not.toThrow();
    expect(() => validateBookingTransition('CONFIRMED', 'CANCELLED', 'CUSTOMER')).not.toThrow();
  });

  it('blocks illegal state transitions from terminal states', () => {
    expect(() => validateBookingTransition('COMPLETED', 'CANCELLED', 'ADMIN')).toThrow(
      /Invalid booking state transition/,
    );
    expect(() => validateBookingTransition('CANCELLED', 'CONFIRMED', 'PROVIDER')).toThrow(
      /Invalid booking state transition/,
    );
    expect(() => validateBookingTransition('NO_SHOW', 'COMPLETED', 'PROVIDER')).toThrow(
      /Invalid booking state transition/,
    );
    expect(() => validateBookingTransition('PENDING', 'COMPLETED', 'PROVIDER')).toThrow(
      /Invalid booking state transition/,
    );
  });

  it('blocks customers from completing or marking no-show', () => {
    expect(() => validateBookingTransition('CONFIRMED', 'COMPLETED', 'CUSTOMER')).toThrow(
      /not permitted/,
    );
    expect(() => validateBookingTransition('CONFIRMED', 'NO_SHOW', 'CUSTOMER')).toThrow(
      /not permitted/,
    );
  });

  it('enforces cancellation and reschedule cutoff for customers only', () => {
    const now = new Date('2026-12-28T10:00:00Z');
    const within24h = new Date('2026-12-29T05:00:00Z'); // 19h ahead
    const outside24h = new Date('2026-12-29T12:00:00Z'); // 26h ahead

    expect(() => assertCustomerCutoffPolicy('cancel', within24h, 24, 'CUSTOMER', now)).toThrow(
      /within 24 hours/,
    );
    expect(() =>
      assertCustomerCutoffPolicy('reschedule', within24h, 24, 'CUSTOMER', now),
    ).toThrow(/within 24 hours/);

    expect(() =>
      assertCustomerCutoffPolicy('cancel', outside24h, 24, 'CUSTOMER', now),
    ).not.toThrow();
    expect(() =>
      assertCustomerCutoffPolicy('cancel', within24h, 24, 'PROVIDER', now),
    ).not.toThrow();
  });
});
