import { BookingStatus } from '../models/Booking';
import { UserRole } from '../models/User';
import { AppError } from '../utils/errors';

export type ActorRole = UserRole | 'SYSTEM';

const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED', 'COMPLETED', 'NO_SHOW'],
  CANCELLED: [],
  COMPLETED: [],
  NO_SHOW: [],
};

const ROLE_TRANSITION_PERMISSIONS: Record<string, ActorRole[]> = {
  'PENDING->CONFIRMED': ['CUSTOMER', 'PROVIDER', 'ADMIN'],
  'PENDING->CANCELLED': ['CUSTOMER', 'PROVIDER', 'ADMIN', 'SYSTEM'],
  'CONFIRMED->CANCELLED': ['CUSTOMER', 'PROVIDER', 'ADMIN'],
  'CONFIRMED->COMPLETED': ['PROVIDER', 'ADMIN'],
  'CONFIRMED->NO_SHOW': ['PROVIDER', 'ADMIN'],
};

/**
 * Validates that a booking state transition is legal in the lifecycle state machine
 * and that the acting role is authorized to perform it.
 */
export function validateBookingTransition(
  currentStatus: BookingStatus,
  nextStatus: BookingStatus,
  actorRole: ActorRole,
): void {
  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      `Invalid booking state transition from ${currentStatus} to ${nextStatus}.`,
      400,
      'INVALID_STATE_TRANSITION',
    );
  }

  const key = `${currentStatus}->${nextStatus}`;
  const allowedRoles = ROLE_TRANSITION_PERMISSIONS[key] || [];
  if (!allowedRoles.includes(actorRole)) {
    throw new AppError(
      `Role ${actorRole} is not permitted to transition booking from ${currentStatus} to ${nextStatus}.`,
      403,
      'FORBIDDEN_TRANSITION',
    );
  }
}

/**
 * Enforces provider-configured cancellation/reschedule cutoff policies for customers.
 * Providers and Admins may override cutoffs when managing exceptions.
 */
export function assertCustomerCutoffPolicy(
  action: 'cancel' | 'reschedule',
  startTimeUtc: Date,
  cutoffHours: number,
  actorRole: ActorRole,
  nowUtc: Date = new Date(),
): void {
  if (actorRole !== 'CUSTOMER') {
    return;
  }

  const msUntilAppointment = startTimeUtc.getTime() - nowUtc.getTime();
  const requiredMs = cutoffHours * 3_600_000;

  if (msUntilAppointment < requiredMs) {
    throw new AppError(
      `Customers cannot ${action} within ${cutoffHours} hours of the appointment start time.`,
      400,
      'CUTOFF_POLICY_VIOLATION',
    );
  }
}
