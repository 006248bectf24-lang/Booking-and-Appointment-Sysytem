import { OpenAPIV3 } from 'openapi-types';

export const swaggerSpec: OpenAPIV3.Document = {
  openapi: '3.0.3',
  info: {
    title: 'AppointFlow — Booking & Appointment System API',
    version: '1.0.0',
    description:
      'Full-stack appointment scheduling API with UTC storage, DST-aware slot generation, atomic MongoDB transaction + unique lock concurrency protection, temporary slot holds, lifecycle state machine, .ics calendar export, and automated email reminders.',
  },
  servers: [{ url: '/api', description: 'API Base Path' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health check',
        responses: { '200': { description: 'Service is healthy' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register Customer or Provider account',
        responses: { '201': { description: 'User registered' }, '409': { description: 'Email exists' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate and obtain JWT token',
        responses: { '200': { description: 'Login successful' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request password reset email/token',
        responses: { '200': { description: 'Reset dispatched' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password using token',
        responses: { '200': { description: 'Password updated' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        summary: 'Get current user and provider profile',
        responses: { '200': { description: 'Profile returned' } },
      },
    },
    '/auth/profile': {
      patch: {
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        summary: 'Update user name, avatarUrl, and timezone',
        responses: { '200': { description: 'Profile updated' } },
      },
    },
    '/providers': {
      get: {
        tags: ['Providers'],
        summary: 'List approved providers with search and category filter',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Approved providers list' } },
      },
    },
    '/providers/{providerId}': {
      get: {
        tags: ['Providers'],
        summary: 'Get approved provider profile, services, and schedule',
        parameters: [{ name: 'providerId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Provider detail' } },
      },
    },
    '/providers/{providerId}/slots': {
      get: {
        tags: ['Providers'],
        summary: 'Compute available & unavailable time slots in customer timezone',
        parameters: [
          { name: 'providerId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'serviceId', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'startDate', in: 'query', required: true, schema: { type: 'string', example: '2026-12-28' } },
          { name: 'endDate', in: 'query', schema: { type: 'string', example: '2027-01-03' } },
          { name: 'timezone', in: 'query', schema: { type: 'string', example: 'Asia/Karachi' } },
          { name: 'includeUnavailable', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: { '200': { description: 'Generated slots' } },
      },
    },
    '/providers/me/dashboard': {
      get: {
        tags: ['Provider Portal'],
        security: [{ bearerAuth: [] }],
        summary: 'Get provider dashboard stats, services, availability, and bookings',
        responses: { '200': { description: 'Provider dashboard data' } },
      },
    },
    '/providers/me/services': {
      post: {
        tags: ['Provider Portal'],
        security: [{ bearerAuth: [] }],
        summary: 'Create a service with duration, buffer, and price',
        responses: { '201': { description: 'Service created' } },
      },
    },
    '/providers/me/availability': {
      put: {
        tags: ['Provider Portal'],
        security: [{ bearerAuth: [] }],
        summary: 'Update weekly schedule, breaks, and date exceptions (rejects overlaps)',
        responses: { '200': { description: 'Availability updated' }, '400': { description: 'Overlap/invalid range' } },
      },
    },
    '/bookings/hold': {
      post: {
        tags: ['Bookings'],
        security: [{ bearerAuth: [] }],
        summary: 'Create a temporary 5-minute slot hold (concurrency-safe)',
        responses: { '201': { description: 'Hold acquired' }, '409': { description: 'Slot already reserved' } },
      },
    },
    '/bookings/{id}/confirm': {
      post: {
        tags: ['Bookings'],
        security: [{ bearerAuth: [] }],
        summary: 'Confirm a held booking and trigger email confirmation',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Booking confirmed' }, '409': { description: 'Hold expired' } },
      },
    },
    '/bookings/my': {
      get: {
        tags: ['Bookings'],
        security: [{ bearerAuth: [] }],
        summary: 'Get current customer bookings',
        responses: { '200': { description: 'Bookings returned' } },
      },
    },
    '/bookings/{id}/cancel': {
      post: {
        tags: ['Bookings'],
        security: [{ bearerAuth: [] }],
        summary: 'Cancel a booking (enforces cutoff policy for customers)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Cancelled' } },
      },
    },
    '/bookings/{id}/reschedule': {
      post: {
        tags: ['Bookings'],
        security: [{ bearerAuth: [] }],
        summary: 'Atomically reschedule booking to a new slot without risking loss of old slot',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Rescheduled' }, '409': { description: 'Target slot unavailable' } },
      },
    },
    '/bookings/{id}/status': {
      post: {
        tags: ['Bookings'],
        security: [{ bearerAuth: [] }],
        summary: 'Provider/Admin updates booking state (CONFIRMED, CANCELLED, COMPLETED, NO_SHOW)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'State transitioned' } },
      },
    },
    '/bookings/{id}/ics': {
      get: {
        tags: ['Bookings'],
        security: [{ bearerAuth: [] }],
        summary: 'Download RFC 5545 .ics calendar invite for a booking',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'ICS file stream' } },
      },
    },
    '/admin/stats': {
      get: {
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        summary: 'Get platform-wide user, provider, and booking statistics',
        responses: { '200': { description: 'Stats returned' } },
      },
    },
    '/admin/providers/{providerId}/approval': {
      patch: {
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        summary: 'Approve or reject a provider account',
        parameters: [{ name: 'providerId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Provider approval updated' } },
      },
    },
    '/cron/run': {
      post: {
        tags: ['System'],
        summary: 'Trigger expired hold cleanup and 24h/1h reminder dispatch',
        responses: { '200': { description: 'Maintenance completed' } },
      },
    },
  },
};
