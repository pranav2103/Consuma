import { Router } from 'express';
import { validateBody, validateQuery, validateParams } from '../middleware/validate.js';

// Import controllers and schemas
import {
  TargetsController,
  createTargetSchema,
  updateTargetSchema,
  idParamSchema as targetIdSchema,
} from '../controllers/targets.js';

import {
  SchedulesController,
  createScheduleSchema,
  updateScheduleSchema,
  scheduleQuerySchema,
  idParamSchema as scheduleIdSchema,
} from '../controllers/schedules.js';

import {
  RunsController,
  runsQuerySchema,
  idParamSchema as runIdSchema,
} from '../controllers/runs.js';

import {
  MetricsController,
  metricsQuerySchema,
} from '../controllers/metrics.js';

const router = Router();

// ============================================================================
// Targets Routes
// ============================================================================

router.post(
  '/targets',
  validateBody(createTargetSchema),
  TargetsController.create
);

router.get('/targets', TargetsController.list);

router.get(
  '/targets/:id',
  validateParams(targetIdSchema),
  TargetsController.get
);

router.put(
  '/targets/:id',
  validateParams(targetIdSchema),
  validateBody(updateTargetSchema),
  TargetsController.update
);

router.delete(
  '/targets/:id',
  validateParams(targetIdSchema),
  TargetsController.delete
);

// ============================================================================
// Schedules Routes
// ============================================================================

router.post(
  '/schedules',
  validateBody(createScheduleSchema),
  SchedulesController.create
);

router.get(
  '/schedules',
  validateQuery(scheduleQuerySchema),
  SchedulesController.list
);

router.get(
  '/schedules/:id',
  validateParams(scheduleIdSchema),
  SchedulesController.get
);

router.put(
  '/schedules/:id',
  validateParams(scheduleIdSchema),
  validateBody(updateScheduleSchema),
  SchedulesController.update
);

router.post(
  '/schedules/:id/pause',
  validateParams(scheduleIdSchema),
  SchedulesController.pause
);

router.post(
  '/schedules/:id/resume',
  validateParams(scheduleIdSchema),
  SchedulesController.resume
);

router.delete(
  '/schedules/:id',
  validateParams(scheduleIdSchema),
  SchedulesController.delete
);

// ============================================================================
// Runs Routes
// ============================================================================

router.get(
  '/runs',
  validateQuery(runsQuerySchema),
  RunsController.list
);

router.get(
  '/runs/:id',
  validateParams(runIdSchema),
  RunsController.get
);

// ============================================================================
// Metrics Routes
// ============================================================================

router.get(
  '/metrics',
  validateQuery(metricsQuerySchema),
  MetricsController.get
);

export default router;
