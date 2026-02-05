import { z } from 'zod';
import { ScheduleModel } from '../models/index.js';

// Validation schemas
export const createScheduleSchema = z.object({
  target_id: z.string().uuid('Must be a valid UUID'),
  type: z.enum(['interval', 'window']),
  interval_seconds: z.number().int().positive().min(1).max(86400), // 1 second to 24 hours
  duration_seconds: z.number().int().positive().optional().nullable(),
}).refine(
  (data) => {
    // Window type requires duration_seconds
    if (data.type === 'window' && !data.duration_seconds) {
      return false;
    }
    return true;
  },
  {
    message: 'duration_seconds is required for window type schedules',
    path: ['duration_seconds'],
  }
);

export const updateScheduleSchema = z.object({
  interval_seconds: z.number().int().positive().min(1).max(86400).optional(),
  duration_seconds: z.number().int().positive().optional().nullable(),
});

export const scheduleQuerySchema = z.object({
  target_id: z.string().uuid().optional(),
  status: z.enum(['active', 'paused', 'completed']).optional(),
  limit: z.string().optional(),
  offset: z.string().optional(),
});

export const idParamSchema = z.object({
  id: z.string().uuid('Must be a valid UUID'),
});

// Scheduler reference for pause/resume hooks
let schedulerRef = null;

/**
 * Set the scheduler reference for pause/resume hooks
 * @param {Object} scheduler - Scheduler instance
 */
export function setSchedulerRef(scheduler) {
  schedulerRef = scheduler;
}

/**
 * Schedules controller
 */
export const SchedulesController = {
  /**
   * Create a new schedule
   * POST /schedules
   */
  create(req, res, next) {
    try {
      const schedule = ScheduleModel.create(req.body);
      
      // Notify scheduler to pick up new schedule
      if (schedulerRef) {
        schedulerRef.addSchedule(schedule);
      }
      
      res.status(201).json(schedule);
    } catch (error) {
      next(error);
    }
  },

  /**
   * List schedules
   * GET /schedules
   */
  list(req, res, next) {
    try {
      const { target_id, status, limit, offset } = req.query;
      const schedules = ScheduleModel.findAll({
        target_id,
        status,
        limit: limit ? parseInt(limit, 10) : undefined,
        offset: offset ? parseInt(offset, 10) : undefined,
      });
      res.json({ schedules, count: schedules.length });
    } catch (error) {
      next(error);
    }
  },

  /**
   * Get a schedule by ID
   * GET /schedules/:id
   */
  get(req, res, next) {
    try {
      const schedule = ScheduleModel.findByIdOrFail(req.params.id);
      res.json(schedule);
    } catch (error) {
      next(error);
    }
  },

  /**
   * Update a schedule
   * PUT /schedules/:id
   */
  update(req, res, next) {
    try {
      const schedule = ScheduleModel.update(req.params.id, req.body);
      
      // Notify scheduler of update
      if (schedulerRef) {
        schedulerRef.updateSchedule(schedule);
      }
      
      res.json(schedule);
    } catch (error) {
      next(error);
    }
  },

  /**
   * Pause a schedule
   * POST /schedules/:id/pause
   */
  pause(req, res, next) {
    try {
      const schedule = ScheduleModel.pause(req.params.id);
      
      // Notify scheduler to stop schedule
      if (schedulerRef) {
        schedulerRef.removeSchedule(schedule.id);
      }
      
      res.json(schedule);
    } catch (error) {
      next(error);
    }
  },

  /**
   * Resume a schedule
   * POST /schedules/:id/resume
   */
  resume(req, res, next) {
    try {
      const schedule = ScheduleModel.resume(req.params.id);
      
      // Notify scheduler to restart schedule
      if (schedulerRef) {
        schedulerRef.addSchedule(schedule);
      }
      
      res.json(schedule);
    } catch (error) {
      next(error);
    }
  },

  /**
   * Delete a schedule
   * DELETE /schedules/:id
   */
  delete(req, res, next) {
    try {
      const scheduleId = req.params.id;
      
      // Notify scheduler to stop schedule before deletion
      if (schedulerRef) {
        schedulerRef.removeSchedule(scheduleId);
      }
      
      ScheduleModel.delete(scheduleId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  },
};
