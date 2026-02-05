import { v4 as uuidv4 } from 'uuid';
import { get, all, run } from '../db/index.js';
import { NotFoundError, ConflictError } from '../utils/errors.js';

/**
 * Target model - represents an HTTP endpoint to call
 */
export const TargetModel = {
  /**
   * Create a new target
   * @param {Object} data - Target data
   * @returns {Object} Created target
   */
  create(data) {
    const id = uuidv4();
    const now = new Date().toISOString();
    const headers = typeof data.headers === 'string' ? data.headers : JSON.stringify(data.headers || {});
    
    run(
      `INSERT INTO targets (id, url, method, headers, body_template, timeout_ms, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, data.url, data.method || 'GET', headers, data.body_template || null, data.timeout_ms || 30000, now, now]
    );
    
    return this.findById(id);
  },

  /**
   * Find a target by ID
   * @param {string} id - Target ID
   * @returns {Object|null} Target or null
   */
  findById(id) {
    const row = get('SELECT * FROM targets WHERE id = ?', [id]);
    if (!row) return null;
    return this._parseRow(row);
  },

  /**
   * Find a target by ID or throw
   * @param {string} id - Target ID
   * @returns {Object} Target
   * @throws {NotFoundError} If target not found
   */
  findByIdOrFail(id) {
    const target = this.findById(id);
    if (!target) {
      throw new NotFoundError('Target', id);
    }
    return target;
  },

  /**
   * Find all targets
   * @param {Object} options - Query options
   * @returns {Array} Array of targets
   */
  findAll(options = {}) {
    const { limit = 100, offset = 0 } = options;
    const rows = all(
      'SELECT * FROM targets ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [limit, offset]
    );
    return rows.map(row => this._parseRow(row));
  },

  /**
   * Update a target
   * @param {string} id - Target ID
   * @param {Object} data - Updated data
   * @returns {Object} Updated target
   */
  update(id, data) {
    this.findByIdOrFail(id);
    
    const now = new Date().toISOString();
    const updates = [];
    const params = [];

    if (data.url !== undefined) {
      updates.push('url = ?');
      params.push(data.url);
    }
    if (data.method !== undefined) {
      updates.push('method = ?');
      params.push(data.method);
    }
    if (data.headers !== undefined) {
      updates.push('headers = ?');
      params.push(typeof data.headers === 'string' ? data.headers : JSON.stringify(data.headers));
    }
    if (data.body_template !== undefined) {
      updates.push('body_template = ?');
      params.push(data.body_template);
    }
    if (data.timeout_ms !== undefined) {
      updates.push('timeout_ms = ?');
      params.push(data.timeout_ms);
    }

    if (updates.length === 0) {
      return this.findById(id);
    }

    updates.push('updated_at = ?');
    params.push(now);
    params.push(id);

    run(`UPDATE targets SET ${updates.join(', ')} WHERE id = ?`, params);
    return this.findById(id);
  },

  /**
   * Delete a target
   * @param {string} id - Target ID
   * @throws {ConflictError} If target has associated schedules
   */
  delete(id) {
    this.findByIdOrFail(id);
    
    // Check for associated schedules
    const schedule = get('SELECT id FROM schedules WHERE target_id = ? LIMIT 1', [id]);
    if (schedule) {
      throw new ConflictError('Cannot delete target with associated schedules. Delete schedules first.');
    }
    
    run('DELETE FROM targets WHERE id = ?', [id]);
  },

  /**
   * Parse a database row into a target object
   * @param {Object} row - Database row
   * @returns {Object} Parsed target
   */
  _parseRow(row) {
    return {
      id: row.id,
      url: row.url,
      method: row.method,
      headers: JSON.parse(row.headers || '{}'),
      body_template: row.body_template,
      timeout_ms: row.timeout_ms,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  },
};
