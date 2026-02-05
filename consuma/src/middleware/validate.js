import { ValidationError } from '../utils/errors.js';

/**
 * Creates a middleware that validates request body against a Zod schema
 * @param {import('zod').ZodSchema} schema - Zod schema to validate against
 * @returns {Function} Express middleware
 */
export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const error = new ValidationError('Invalid request body', result.error.errors);
      return next(error);
    }
    req.body = result.data;
    next();
  };
}

/**
 * Creates a middleware that validates request query against a Zod schema
 * @param {import('zod').ZodSchema} schema - Zod schema to validate against
 * @returns {Function} Express middleware
 */
export function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const error = new ValidationError('Invalid query parameters', result.error.errors);
      return next(error);
    }
    req.query = result.data;
    next();
  };
}

/**
 * Creates a middleware that validates request params against a Zod schema
 * @param {import('zod').ZodSchema} schema - Zod schema to validate against
 * @returns {Function} Express middleware
 */
export function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      const error = new ValidationError('Invalid path parameters', result.error.errors);
      return next(error);
    }
    req.params = result.data;
    next();
  };
}
