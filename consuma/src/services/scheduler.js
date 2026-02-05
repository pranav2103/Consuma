import { logger } from '../utils/logger.js';
import { config } from '../config.js';
import { ScheduleModel, RunModel, TargetModel } from '../models/index.js';

/**
 * Scheduler Engine - manages scheduled tasks and triggers executions
 */
export class Scheduler {
  constructor(executor) {
    this.executor = executor;
    this.schedules = new Map(); // Map of schedule_id -> timer info
    this.tickInterval = null;
    this.isRunning = false;
  }

  /**
   * Start the scheduler
   */
  start() {
    if (this.isRunning) {
      logger.warn('Scheduler is already running');
      return;
    }

    logger.info('Starting scheduler engine');
    this.isRunning = true;

    // Load all active schedules
    const activeSchedules = ScheduleModel.findActive();
    logger.info(`Loading ${activeSchedules.length} active schedules`);

    for (const schedule of activeSchedules) {
      this.addSchedule(schedule);
    }

    // Start the tick interval for checking window expiry
    this.tickInterval = setInterval(() => {
      this._checkWindowExpiry();
    }, config.schedulerTickMs);

    logger.info('Scheduler engine started');
  }

  /**
   * Stop the scheduler
   */
  stop() {
    if (!this.isRunning) {
      return;
    }

    logger.info('Stopping scheduler engine');
    this.isRunning = false;

    // Clear all timers
    for (const [scheduleId, timerInfo] of this.schedules) {
      if (timerInfo.timer) {
        clearInterval(timerInfo.timer);
      }
    }
    this.schedules.clear();

    // Clear tick interval
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }

    logger.info('Scheduler engine stopped');
  }

  /**
   * Add a schedule to the scheduler
   * @param {Object} schedule - Schedule object
   */
  addSchedule(schedule) {
    if (!this.isRunning) {
      return;
    }

    if (schedule.status !== 'active') {
      logger.debug(`Skipping non-active schedule ${schedule.id}`);
      return;
    }

    // Check if window has expired
    if (schedule.type === 'window' && schedule.ends_at) {
      const endsAt = new Date(schedule.ends_at);
      if (endsAt <= new Date()) {
        logger.info(`Window schedule ${schedule.id} has expired, marking as completed`);
        ScheduleModel.complete(schedule.id);
        return;
      }
    }

    // Remove existing timer if any
    this.removeSchedule(schedule.id);

    logger.info(`Adding schedule ${schedule.id} (${schedule.type}, every ${schedule.interval_seconds}s)`);

    // Calculate when to start based on last run
    let initialDelay = 0;
    if (schedule.last_run_at) {
      const lastRun = new Date(schedule.last_run_at);
      const nextRun = new Date(lastRun.getTime() + schedule.interval_seconds * 1000);
      const now = new Date();
      
      if (nextRun > now) {
        initialDelay = nextRun.getTime() - now.getTime();
      }
    }

    // Schedule the first execution
    const timerInfo = {
      scheduleId: schedule.id,
      intervalMs: schedule.interval_seconds * 1000,
      timer: null,
      timeout: null,
    };

    // Set initial delay then start interval
    if (initialDelay > 0) {
      logger.debug(`Schedule ${schedule.id} will start in ${Math.round(initialDelay / 1000)}s`);
      timerInfo.timeout = setTimeout(() => {
        this._executeSchedule(schedule.id);
        timerInfo.timer = setInterval(() => {
          this._executeSchedule(schedule.id);
        }, timerInfo.intervalMs);
      }, initialDelay);
    } else {
      // Execute immediately and start interval
      this._executeSchedule(schedule.id);
      timerInfo.timer = setInterval(() => {
        this._executeSchedule(schedule.id);
      }, timerInfo.intervalMs);
    }

    this.schedules.set(schedule.id, timerInfo);
  }

  /**
   * Remove a schedule from the scheduler
   * @param {string} scheduleId - Schedule ID
   */
  removeSchedule(scheduleId) {
    const timerInfo = this.schedules.get(scheduleId);
    if (timerInfo) {
      if (timerInfo.timer) {
        clearInterval(timerInfo.timer);
      }
      if (timerInfo.timeout) {
        clearTimeout(timerInfo.timeout);
      }
      this.schedules.delete(scheduleId);
      logger.debug(`Removed schedule ${scheduleId} from scheduler`);
    }
  }

  /**
   * Update a schedule in the scheduler
   * @param {Object} schedule - Updated schedule object
   */
  updateSchedule(schedule) {
    if (schedule.status === 'active') {
      // Re-add with new settings
      this.addSchedule(schedule);
    } else {
      this.removeSchedule(schedule.id);
    }
  }

  /**
   * Execute a scheduled task
   * @param {string} scheduleId - Schedule ID
   */
  async _executeSchedule(scheduleId) {
    try {
      // Get fresh schedule data
      const schedule = ScheduleModel.findById(scheduleId);
      if (!schedule) {
        logger.warn(`Schedule ${scheduleId} not found, removing from scheduler`);
        this.removeSchedule(scheduleId);
        return;
      }

      // Check if still active
      if (schedule.status !== 'active') {
        logger.debug(`Schedule ${scheduleId} is not active, removing from scheduler`);
        this.removeSchedule(scheduleId);
        return;
      }

      // Check window expiry
      if (schedule.type === 'window' && schedule.ends_at) {
        const endsAt = new Date(schedule.ends_at);
        if (endsAt <= new Date()) {
          logger.info(`Window schedule ${scheduleId} has expired, marking as completed`);
          ScheduleModel.complete(scheduleId);
          this.removeSchedule(scheduleId);
          return;
        }
      }

      // Get target
      const target = TargetModel.findById(schedule.target_id);
      if (!target) {
        logger.error(`Target ${schedule.target_id} not found for schedule ${scheduleId}`);
        return;
      }

      // Create run record
      const scheduledAt = new Date().toISOString();
      const run = RunModel.create({
        schedule_id: scheduleId,
        scheduled_at: scheduledAt,
      });

      if (!run) {
        // Duplicate run (already exists for this schedule + time)
        logger.debug(`Run already exists for schedule ${scheduleId} at ${scheduledAt}`);
        return;
      }

      // Update last run time
      ScheduleModel.updateLastRunAt(scheduleId);

      // Execute the request (non-blocking)
      this.executor.execute(run, target).catch(error => {
        logger.error({ error, runId: run.id }, 'Error executing request');
      });

    } catch (error) {
      logger.error({ error, scheduleId }, 'Error in schedule execution');
    }
  }

  /**
   * Check for expired window schedules
   */
  _checkWindowExpiry() {
    const now = new Date();
    
    for (const [scheduleId] of this.schedules) {
      const schedule = ScheduleModel.findById(scheduleId);
      if (!schedule) continue;

      if (schedule.type === 'window' && schedule.ends_at) {
        const endsAt = new Date(schedule.ends_at);
        if (endsAt <= now) {
          logger.info(`Window schedule ${scheduleId} has expired, marking as completed`);
          ScheduleModel.complete(scheduleId);
          this.removeSchedule(scheduleId);
        }
      }
    }
  }

  /**
   * Get scheduler status
   * @returns {Object} Status info
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      activeSchedules: this.schedules.size,
      scheduleIds: Array.from(this.schedules.keys()),
    };
  }
}
