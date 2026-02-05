import { z } from 'zod';
import { RunModel, AttemptModel } from '../models/index.js';

// Validation schemas
export const runsQuerySchema = z.object({
  schedule_id: z.string().uuid().optional(),
  status: z.enum(['pending', 'running', 'success', 'failed']).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.string().optional(),
  offset: z.string().optional(),
});

export const idParamSchema = z.object({
  id: z.string().uuid('Must be a valid UUID'),
});

/**
 * Runs controller
 */
export const RunsController = {
  /**
   * List runs with optional filters
   * GET /runs
   */
  list(req, res, next) {
    try {
      const { schedule_id, status, from, to, limit, offset } = req.query;
      const runs = RunModel.findAll({
        schedule_id,
        status,
        from,
        to,
        limit: limit ? parseInt(limit, 10) : undefined,
        offset: offset ? parseInt(offset, 10) : undefined,
      });
      res.json({ runs, count: runs.length });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Get a run by ID with attempt history
   * GET /runs/:id
   */
  get(req, res, next) {
    try {
      const run = RunModel.findByIdOrFail(req.params.id);
      const attempts = AttemptModel.findByRunId(run.id);
      
      res.json({
        ...run,
        attempts,
      });
    } catch (error) {
      next(error);
    }
  },
};
