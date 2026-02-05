import { v4 as uuidv4 } from 'uuid';
import { get, all, run } from '../db/index.js';

/**
 * Attempt model - stores request/response details for each execution attempt
 */
export const AttemptModel = {
  /**
   * Create a new attempt record
   * @param {Object} data - Attempt data
   * @returns {Object} Created attempt
   */
  create(data) {
    const id = uuidv4();
    const now = new Date().toISOString();
    
    // Get the next attempt number for this run
    const lastAttempt = get(
      'SELECT MAX(attempt_number) as max_num FROM attempts WHERE run_id = ?',
      [data.run_id]
    );
    const attemptNumber = (lastAttempt?.max_num || 0) + 1;
    
    run(
      `INSERT INTO attempts (id, run_id, attempt_number, status_code, error_type, latency_ms, response_size, request_snapshot, response_snapshot, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.run_id,
        attemptNumber,
        data.status_code || null,
        data.error_type || 'none',
        data.latency_ms || null,
        data.response_size || null,
        data.request_snapshot || null,
        data.response_snapshot || null,
        now,
      ]
    );
    
    return this.findById(id);
  },

  /**
   * Find an attempt by ID
   * @param {string} id - Attempt ID
   * @returns {Object|null} Attempt or null
   */
  findById(id) {
    const row = get('SELECT * FROM attempts WHERE id = ?', [id]);
    if (!row) return null;
    return this._parseRow(row);
  },

  /**
   * Find all attempts for a run
   * @param {string} runId - Run ID
   * @returns {Array} Array of attempts
   */
  findByRunId(runId) {
    const rows = all(
      'SELECT * FROM attempts WHERE run_id = ? ORDER BY attempt_number ASC',
      [runId]
    );
    return rows.map(row => this._parseRow(row));
  },

  /**
   * Get attempt statistics
   * @param {Object} options - Filter options
   * @returns {Object} Statistics
   */
  getStats(options = {}) {
    const { from, to } = options;
    
    let whereClause = '1=1';
    const params = [];
    
    if (from) {
      whereClause += ' AND created_at >= ?';
      params.push(from);
    }
    if (to) {
      whereClause += ' AND created_at <= ?';
      params.push(to);
    }
    
    const stats = get(`
      SELECT
        COUNT(*) as total,
        AVG(latency_ms) as avg_latency,
        MIN(latency_ms) as min_latency,
        MAX(latency_ms) as max_latency,
        SUM(CASE WHEN error_type = 'none' THEN 1 ELSE 0 END) as successful,
        SUM(CASE WHEN error_type = 'timeout' THEN 1 ELSE 0 END) as timeout_errors,
        SUM(CASE WHEN error_type = 'dns' THEN 1 ELSE 0 END) as dns_errors,
        SUM(CASE WHEN error_type = 'connection' THEN 1 ELSE 0 END) as connection_errors,
        SUM(CASE WHEN error_type = '4xx' THEN 1 ELSE 0 END) as client_errors,
        SUM(CASE WHEN error_type = '5xx' THEN 1 ELSE 0 END) as server_errors
      FROM attempts
      WHERE ${whereClause}
    `, params);
    
    return {
      total: stats?.total || 0,
      successful: stats?.successful || 0,
      avg_latency_ms: stats?.avg_latency ? Math.round(stats.avg_latency) : null,
      min_latency_ms: stats?.min_latency || null,
      max_latency_ms: stats?.max_latency || null,
      errors: {
        timeout: stats?.timeout_errors || 0,
        dns: stats?.dns_errors || 0,
        connection: stats?.connection_errors || 0,
        client_4xx: stats?.client_errors || 0,
        server_5xx: stats?.server_errors || 0,
      },
    };
  },

  /**
   * Parse a database row into an attempt object
   * @param {Object} row - Database row
   * @returns {Object} Parsed attempt
   */
  _parseRow(row) {
    return {
      id: row.id,
      run_id: row.run_id,
      attempt_number: row.attempt_number,
      status_code: row.status_code,
      error_type: row.error_type,
      latency_ms: row.latency_ms,
      response_size: row.response_size,
      request_snapshot: row.request_snapshot ? JSON.parse(row.request_snapshot) : null,
      response_snapshot: row.response_snapshot ? JSON.parse(row.response_snapshot) : null,
      created_at: row.created_at,
    };
  },
};
