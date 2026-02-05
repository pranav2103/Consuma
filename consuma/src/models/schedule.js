import { v4 as uuidv4 } from 'uuid';
import { get, all, run } from '../db/index.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';
import { TargetModel } from './target.js';

/**
 * Schedule model - represents a scheduled job that triggers requests
 */
export const ScheduleModel = {
  /**
   * Create a new schedule
   * @param {Object} data - Schedule data
   * @returns {Object} Created schedule
   */
  create(data) {
    // Validate target exists
    TargetModel.findByIdOrFail(data.target_id);
    
    const id = uuidv4();
    const now = new Date().toISOString();
    
    let endsAt = null;
    if (data.type === 'window' && data.duration_seconds) {
      const endTime = new Date(Date.now() + data.duration_seconds * 1000);
      endsAt = endTime.toISOString();
    }
    
    run(
      `INSERT INTO schedules (id, target_id, type, interval_seconds, duration_seconds, status, started_at, ends_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.target_id,
        data.type,
        data.interval_seconds,
        data.duration_seconds || null,
        'active',
        now,
        endsAt,
        now,
        now,
      ]
    );
    
    return this.findById(id);
  },

  /**
   * Find a schedule by ID
   * @param {string} id - Schedule ID
   * @returns {Object|null} Schedule or null
   */
  findById(id) {
    const row = get('SELECT * FROM schedules WHERE id = ?', [id]);
    if (!row) return null;
    return this._parseRow(row);
  },

  /**
   * Find a schedule by ID or throw
   * @param {string} id - Schedule ID
   * @returns {Object} Schedule
   * @throws {NotFoundError} If schedule not found
   */
  findByIdOrFail(id) {
    const schedule = this.findById(id);
    if (!schedule) {
      throw new NotFoundError('Schedule', id);
    }
    return schedule;
  },

  /**
   * Find all schedules with optional filters
   * @param {Object} options - Query options
   * @returns {Array} Array of schedules
   */
  findAll(options = {}) {
    const { target_id, status, limit = 100, offset = 0 } = options;
    
    let sql = 'SELECT * FROM schedules WHERE 1=1';
    const params = [];
    
    if (target_id) {
      sql += ' AND target_id = ?';
      params.push(target_id);
    }
    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    
    const rows = all(sql, params);
    return rows.map(row => this._parseRow(row));
  },

  /**
   * Find all active schedules
   * @returns {Array} Array of active schedules
   */
  findActive() {
    const rows = all('SELECT * FROM schedules WHERE status = ?', ['active']);
    return rows.map(row => this._parseRow(row));
  },

  /**
   * Update a schedule
   * @param {string} id - Schedule ID
   * @param {Object} data - Updated data
   * @returns {Object} Updated schedule
   */
  update(id, data) {
    this.findByIdOrFail(id);
    
    const now = new Date().toISOString();
    const updates = [];
    const params = [];

    if (data.interval_seconds !== undefined) {
      updates.push('interval_seconds = ?');
      params.push(data.interval_seconds);
    }
    if (data.duration_seconds !== undefined) {
      updates.push('duration_seconds = ?');
      params.push(data.duration_seconds);
    }

    if (updates.length === 0) {
      return this.findById(id);
    }

    updates.push('updated_at = ?');
    params.push(now);
    params.push(id);

    run(`UPDATE schedules SET ${updates.join(', ')} WHERE id = ?`, params);
    return this.findById(id);
  },

  /**
   * Pause a schedule
   * @param {string} id - Schedule ID
   * @returns {Object} Updated schedule
   */
  pause(id) {
    const schedule = this.findByIdOrFail(id);
    
    if (schedule.status === 'completed') {
      throw new BadRequestError('Cannot pause a completed schedule');
    }
    if (schedule.status === 'paused') {
      return schedule;
    }
    
    const now = new Date().toISOString();
    run('UPDATE schedules SET status = ?, updated_at = ? WHERE id = ?', ['paused', now, id]);
    return this.findById(id);
  },

  /**
   * Resume a schedule
   * @param {string} id - Schedule ID
   * @returns {Object} Updated schedule
   */
  resume(id) {
    const schedule = this.findByIdOrFail(id);
    
    if (schedule.status === 'completed') {
      throw new BadRequestError('Cannot resume a completed schedule');
    }
    if (schedule.status === 'active') {
      return schedule;
    }
    
    const now = new Date().toISOString();
    run('UPDATE schedules SET status = ?, updated_at = ? WHERE id = ?', ['active', now, id]);
    return this.findById(id);
  },

  /**
   * Mark a schedule as completed
   * @param {string} id - Schedule ID
   * @returns {Object} Updated schedule
   */
  complete(id) {
    const now = new Date().toISOString();
    run('UPDATE schedules SET status = ?, updated_at = ? WHERE id = ?', ['completed', now, id]);
    return this.findById(id);
  },

  /**
   * Update the last run time for a schedule
   * @param {string} id - Schedule ID
   */
  updateLastRunAt(id) {
    const now = new Date().toISOString();
    run('UPDATE schedules SET last_run_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
  },

  /**
   * Delete a schedule
   * @param {string} id - Schedule ID
   */
  delete(id) {
    this.findByIdOrFail(id);
    run('DELETE FROM schedules WHERE id = ?', [id]);
  },

  /**
   * Parse a database row into a schedule object
   * @param {Object} row - Database row
   * @returns {Object} Parsed schedule
   */
  _parseRow(row) {
    return {
      id: row.id,
      target_id: row.target_id,
      type: row.type,
      interval_seconds: row.interval_seconds,
      duration_seconds: row.duration_seconds,
      status: row.status,
      started_at: row.started_at,
      ends_at: row.ends_at,
      last_run_at: row.last_run_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  },
};
