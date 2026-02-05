import { z } from 'zod';
import { RunModel, AttemptModel, ScheduleModel } from '../models/index.js';

// Validation schemas
export const metricsQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

/**
 * Metrics controller
 */
export const MetricsController = {
  /**
   * Get aggregated metrics
   * GET /metrics
   */
  get(req, res, next) {
    try {
      const { from, to } = req.query;
      
      // Get run statistics
      const runStats = RunModel.getStats({ from, to });
      
      // Get attempt statistics
      const attemptStats = AttemptModel.getStats({ from, to });
      
      // Get schedule counts
      const schedules = ScheduleModel.findAll({ limit: 10000 });
      const scheduleStats = {
        total: schedules.length,
        active: schedules.filter(s => s.status === 'active').length,
        paused: schedules.filter(s => s.status === 'paused').length,
        completed: schedules.filter(s => s.status === 'completed').length,
      };
      
      res.json({
        generated_at: new Date().toISOString(),
        filters: { from, to },
        schedules: scheduleStats,
        runs: runStats,
        requests: attemptStats,
      });
    } catch (error) {
      next(error);
    }
  },
};
