import { v4 as uuidv4 } from 'uuid';
import { get, all, run } from '../db/index.js';
import { NotFoundError } from '../utils/errors.js';

/**
 * Run model - represents a single execution of a schedule
 */
export const RunModel = {
  /**
   * Create a new run
   * @param {Object} data - Run data
   * @returns {Object} Created run
   */
  create(data) {
    const id = uuidv4();
    const now = new Date().toISOString();
    const scheduledAt = data.scheduled_at || now;
    
    try {
      run(
        `INSERT INTO runs (id, schedule_id, scheduled_at, status, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [id, data.schedule_id, scheduledAt, 'pending', now]
      );
      return this.findById(id);
    } catch (error) {
      // Handle unique constraint violation (duplicate run)
      if (error.message && error.message.includes('UNIQUE constraint failed')) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Find a run by ID
   * @param {string} id - Run ID
   * @returns {Object|null} Run or null
   */
  findById(id) {
    const row = get('SELECT * FROM runs WHERE id = ?', [id]);
    if (!row) return null;
    return this._parseRow(row);
  },

  /**
   * Find a run by ID or throw
   * @param {string} id - Run ID
   * @returns {Object} Run
   * @throws {NotFoundError} If run not found
   */
  findByIdOrFail(id) {
    const runRecord = this.findById(id);
    if (!runRecord) {
      throw new NotFoundError('Run', id);
    }
    return runRecord;
  },

  /**
   * Find runs with optional filters
   * @param {Object} options - Query options
   * @returns {Array} Array of runs
   */
  findAll(options = {}) {
    const { schedule_id, status, from, to, limit = 100, offset = 0 } = options;
    
    let sql = 'SELECT * FROM runs WHERE 1=1';
    const params = [];
    
    if (schedule_id) {
      sql += ' AND schedule_id = ?';
      params.push(schedule_id);
    }
    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (from) {
      sql += ' AND scheduled_at >= ?';
      params.push(from);
    }
    if (to) {
      sql += ' AND scheduled_at <= ?';
      params.push(to);
    }
    
    sql += ' ORDER BY scheduled_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    
    const rows = all(sql, params);
    return rows.map(row => this._parseRow(row));
  },

  /**
   * Find pending runs that are ready to execute
   * @returns {Array} Array of pending runs
   */
  findPending() {
    const rows = all('SELECT * FROM runs WHERE status = ?', ['pending']);
    return rows.map(row => this._parseRow(row));
  },

  /**
   * Find stale running runs (from before a given time)
   * @param {string} beforeTime - ISO timestamp
   * @returns {Array} Array of stale runs
   */
  findStaleRunning(beforeTime) {
    const rows = all(
      'SELECT * FROM runs WHERE status = ? AND started_at < ?',
      ['running', beforeTime]
    );
    return rows.map(row => this._parseRow(row));
  },

  /**
   * Start a run (mark as running)
   * @param {string} id - Run ID
   * @returns {boolean} True if successfully started (wasn't already running)
   */
  start(id) {
    const now = new Date().toISOString();
    const result = run(
      'UPDATE runs SET status = ?, started_at = ? WHERE id = ? AND status = ?',
      ['running', now, id, 'pending']
    );
    return result.changes > 0;
  },

  /**
   * Complete a run successfully
   * @param {string} id - Run ID
   */
  complete(id) {
    const now = new Date().toISOString();
    run('UPDATE runs SET status = ?, completed_at = ? WHERE id = ?', ['success', now, id]);
  },

  /**
   * Mark a run as failed
   * @param {string} id - Run ID
   */
  fail(id) {
    const now = new Date().toISOString();
    run('UPDATE runs SET status = ?, completed_at = ? WHERE id = ?', ['failed', now, id]);
  },

  /**
   * Get run statistics
   * @param {Object} options - Filter options
   * @returns {Object} Statistics
   */
  getStats(options = {}) {
    const { schedule_id, from, to } = options;
    
    let whereClause = '1=1';
    const params = [];
    
    if (schedule_id) {
      whereClause += ' AND schedule_id = ?';
      params.push(schedule_id);
    }
    if (from) {
      whereClause += ' AND scheduled_at >= ?';
      params.push(from);
    }
    if (to) {
      whereClause += ' AND scheduled_at <= ?';
      params.push(to);
    }
    
    const stats = get(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) as running
      FROM runs
      WHERE ${whereClause}
    `, params);
    
    return {
      total: stats?.total || 0,
      success: stats?.success || 0,
      failed: stats?.failed || 0,
      pending: stats?.pending || 0,
      running: stats?.running || 0,
      success_rate: stats?.total > 0 ? (stats.success / stats.total * 100).toFixed(2) : 0,
    };
  },

  /**
   * Parse a database row into a run object
   * @param {Object} row - Database row
   * @returns {Object} Parsed run
   */
  _parseRow(row) {
    return {
      id: row.id,
      schedule_id: row.schedule_id,
      scheduled_at: row.scheduled_at,
      started_at: row.started_at,
      completed_at: row.completed_at,
      status: row.status,
      created_at: row.created_at,
    };
  },
};
