import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

/**
 * Middleware penanganan error global.
 * Mengembalikan response JSON dengan format yang konsisten.
 */
export function errorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const statusCode = err.statusCode ?? 500;

  const response: any = {
    error: err.message || 'Terjadi kesalahan internal server',
  };

  if (process.env.NODE_ENV === 'development') {
    response.stack = err.stack;
    response.details = err;
  }

  res.status(statusCode).json(response);
}

/**
 * Helper untuk membuat AppError dengan status code kustom.
 */
export function createError(message: string, statusCode: number = 500): AppError {
  const err = new Error(message) as AppError;
  err.statusCode = statusCode;
  err.isOperational = true;
  return err;
}