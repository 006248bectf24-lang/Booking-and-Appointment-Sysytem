import dns from 'dns/promises';
import { z } from 'zod';
import { env } from '../config/env';

/**
 * Enforces strong password complexity:
 * - Minimum 8 characters
 * - At least 1 uppercase letter (A-Z)
 * - At least 1 lowercase letter (a-z)
 * - At least 1 numeric digit (0-9)
 * - At least 1 special character (@$!%*?&#^()_+-=)
 */
export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(100, 'Password cannot exceed 100 characters.')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter (A-Z).')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter (a-z).')
  .regex(/[0-9]/, 'Password must contain at least one number (0-9).')
  .regex(
    /[^A-Za-z0-9]/,
    'Password must contain at least one special character (e.g. @, $, !, %, *, ?, &).',
  );

const TRUSTED_DEV_DOMAINS = new Set(['appointflow.dev', 'test.dev']);

/**
 * Verifies that an email domain has valid MX mail records (so disposable or typo
 * domains are rejected while real providers like gmail.com pass cleanly).
 */
export async function verifyEmailDomainHasMx(email: string): Promise<boolean> {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return false;

  if (env.nodeEnv === 'test' || TRUSTED_DEV_DOMAINS.has(domain)) {
    return true;
  }

  try {
    const records = await dns.resolveMx(domain);
    return Array.isArray(records) && records.length > 0;
  } catch {
    return false;
  }
}
