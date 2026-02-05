import { logger } from '../utils/logger.js';
import { RunModel, ScheduleModel } from '../models/index.js';

/**
 * Recovery Manager - handles startup recovery and cleanup
 */
export class RecoveryManager {
  constructor() {
    this.recoveryPerformed = false;
  }

  /**
   * Perform startup recovery
   * This should be called before starting the scheduler
   */
  recover() {
    if (this.recoveryPerformed) {
      logger.warn('Recovery already performed');
      return;
    }

    logger.info('Starting recovery process');

    try {
      // 1. Mark stale running runs as failed
      this._recoverStaleRuns();

      // 2. Check and complete expired window schedules
      this._recoverExpiredWindows();

      this.recoveryPerformed = true;
      logger.info('Recovery process completed');

    } catch (error) {
      logger.error({ error }, 'Error during recovery process');
      throw error;
    }
  }

  /**
   * Mark runs that were running when server crashed as failed
   */
  _recoverStaleRuns() {
    // Find runs that are still marked as "running"
    // These are from before the server crashed
    const now = new Date().toISOString();
    
    // Consider any run started more than 5 minutes ago as stale
    const staleThreshold = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    
    const staleRuns = RunModel.findStaleRunning(staleThreshold);
    
    if (staleRuns.length > 0) {
      logger.info(`Found ${staleRuns.length} stale running runs, marking as failed`);
      
      for (const run of staleRuns) {
        RunModel.fail(run.id);
        logger.debug(`Marked run ${run.id} as failed (stale from previous session)`);
      }
    } else {
      logger.debug('No stale runs found');
    }

    // Also mark any pending runs that are too old as failed
    // (they missed their execution window)
    const pendingRuns = RunModel.findPending();
    const oldPendingThreshold = Date.now() - 60 * 1000; // 1 minute
    
    let oldPendingCount = 0;
    for (const run of pendingRuns) {
      const createdAt = new Date(run.created_at).getTime();
      if (createdAt < oldPendingThreshold) {
        RunModel.fail(run.id);
        oldPendingCount++;
        logger.debug(`Marked old pending run ${run.id} as failed`);
      }
    }
    
    if (oldPendingCount > 0) {
      logger.info(`Marked ${oldPendingCount} old pending runs as failed`);
    }
  }

  /**
   * Check for expired window schedules and mark them as completed
   */
  _recoverExpiredWindows() {
    const activeSchedules = ScheduleModel.findActive();
    const now = new Date();
    let expiredCount = 0;

    for (const schedule of activeSchedules) {
      if (schedule.type === 'window' && schedule.ends_at) {
        const endsAt = new Date(schedule.ends_at);
        if (endsAt <= now) {
          ScheduleModel.complete(schedule.id);
          expiredCount++;
          logger.debug(`Marked expired window schedule ${schedule.id} as completed`);
        }
      }
    }

    if (expiredCount > 0) {
      logger.info(`Marked ${expiredCount} expired window schedules as completed`);
    } else {
      logger.debug('No expired window schedules found');
    }
  }

  /**
   * Get recovery status
   * @returns {Object} Status info
   */
  getStatus() {
    return {
      recoveryPerformed: this.recoveryPerformed,
    };
  }
}
