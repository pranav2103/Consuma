import { z } from 'zod';
import { TargetModel } from '../models/index.js';

// Validation schemas
export const createTargetSchema = z.object({
  url: z.string().url('Must be a valid URL'),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']).default('GET'),
  headers: z.record(z.string()).optional().default({}),
  body_template: z.string().optional().nullable(),
  timeout_ms: z.number().int().positive().max(300000).optional().default(30000),
});

export const updateTargetSchema = z.object({
  url: z.string().url('Must be a valid URL').optional(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']).optional(),
  headers: z.record(z.string()).optional(),
  body_template: z.string().optional().nullable(),
  timeout_ms: z.number().int().positive().max(300000).optional(),
});

export const idParamSchema = z.object({
  id: z.string().uuid('Must be a valid UUID'),
});

/**
 * Targets controller
 */
export const TargetsController = {
  /**
   * Create a new target
   * POST /targets
   */
  create(req, res, next) {
    try {
      const target = TargetModel.create(req.body);
      res.status(201).json(target);
    } catch (error) {
      next(error);
    }
  },

  /**
   * List all targets
   * GET /targets
   */
  list(req, res, next) {
    try {
      const { limit, offset } = req.query;
      const targets = TargetModel.findAll({
        limit: limit ? parseInt(limit, 10) : undefined,
        offset: offset ? parseInt(offset, 10) : undefined,
      });
      res.json({ targets, count: targets.length });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Get a target by ID
   * GET /targets/:id
   */
  get(req, res, next) {
    try {
      const target = TargetModel.findByIdOrFail(req.params.id);
      res.json(target);
    } catch (error) {
      next(error);
    }
  },

  /**
   * Update a target
   * PUT /targets/:id
   */
  update(req, res, next) {
    try {
      const target = TargetModel.update(req.params.id, req.body);
      res.json(target);
    } catch (error) {
      next(error);
    }
  },

  /**
   * Delete a target
   * DELETE /targets/:id
   */
  delete(req, res, next) {
    try {
      TargetModel.delete(req.params.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  },
};
