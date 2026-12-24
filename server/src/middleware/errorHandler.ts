import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: err.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      errors: err.errors,
    });
    return;
  }

  const anyErr = err as { code?: number; message?: string };
  if (anyErr?.code === 11000) {
    res.status(409).json({
      success: false,
      code: 'DUPLICATE_RESOURCE',
      message: 'A conflicting record already exists.',
    });
    return;
  }

  console.error('[ErrorHandler]', err);
  res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred.',
  });
}
