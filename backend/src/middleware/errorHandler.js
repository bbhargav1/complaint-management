import multer from 'multer';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `File exceeds maximum allowed size (${Math.round(env.maxFileSizeBytes / (1024 * 1024))} MB).`
        : err.code === 'LIMIT_FILE_COUNT'
          ? 'Too many attachments uploaded (maximum 5 files).'
          : err.message;
    return res.status(400).json({
      error: message,
      code: err.code
    });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      error: `Invalid identifier format for ${err.path}.`,
      code: 'INVALID_ID'
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message
    }));
    return res.status(400).json({
      error: 'Database validation failed.',
      code: 'VALIDATION_ERROR',
      details
    });
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      error: `A record with this ${field} already exists.`,
      code: 'DUPLICATE_KEY'
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {})
    });
  }

  if (env.nodeEnv !== 'test') {
    console.error('[UnhandledError]', err);
  }

  return res.status(500).json({
    error: 'Internal server error.',
    code: 'INTERNAL_ERROR'
  });
}
