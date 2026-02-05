import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let db = null;
let SQL = null;

/**
 * Initialize the SQLite database
 * @returns {Promise<Database>} The database instance
 */
export async function initDatabase() {
  if (db) return db;

  // Initialize sql.js
  SQL = await initSqlJs();

  // Ensure data directory exists
  const dbDir = path.dirname(config.dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // Load existing database or create new one
  if (fs.existsSync(config.dbPath)) {
    logger.info(`Loading existing database from ${config.dbPath}`);
    const fileBuffer = fs.readFileSync(config.dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    logger.info(`Creating new database at ${config.dbPath}`);
    db = new SQL.Database();
  }

  // Run schema migrations
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf-8');
  db.run(schema);

  // Save database to file
  saveDatabase();

  logger.info('Database initialized successfully');
  return db;
}

/**
 * Get the database instance
 * @returns {Database} The database instance
 */
export function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

/**
 * Save the database to disk
 */
export function saveDatabase() {
  if (!db) return;
  
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(config.dbPath, buffer);
}

/**
 * Close the database connection
 */
export function closeDatabase() {
  if (db) {
    saveDatabase();
    db.close();
    db = null;
    logger.info('Database connection closed');
  }
}

/**
 * Run a query that modifies data (INSERT, UPDATE, DELETE)
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Object} Result with changes and lastInsertRowid
 */
export function run(sql, params = []) {
  const database = getDatabase();
  database.run(sql, params);
  
  // Get the number of rows modified (sql.js specific API)
  const changes = database.getRowsModified();
  
  // Get last insert rowid
  const lastIdResult = database.exec('SELECT last_insert_rowid()')[0];
  const lastInsertRowid = lastIdResult?.values[0]?.[0] || 0;
  
  saveDatabase();
  
  return {
    changes,
    lastInsertRowid,
  };
}

/**
 * Run a query that returns a single row
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Object|null} The row or null
 */
export function get(sql, params = []) {
  const database = getDatabase();
  const stmt = database.prepare(sql);
  stmt.bind(params);
  
  if (stmt.step()) {
    const columns = stmt.getColumnNames();
    const values = stmt.get();
    stmt.free();
    
    const row = {};
    columns.forEach((col, i) => {
      row[col] = values[i];
    });
    return row;
  }
  
  stmt.free();
  return null;
}

/**
 * Run a query that returns multiple rows
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Array} Array of rows
 */
export function all(sql, params = []) {
  const database = getDatabase();
  const stmt = database.prepare(sql);
  stmt.bind(params);
  
  const rows = [];
  const columns = stmt.getColumnNames();
  
  while (stmt.step()) {
    const values = stmt.get();
    const row = {};
    columns.forEach((col, i) => {
      row[col] = values[i];
    });
    rows.push(row);
  }
  
  stmt.free();
  return rows;
}

/**
 * Run multiple statements in a transaction
 * @param {Function} fn - Function that performs database operations
 * @returns {*} Result of the function
 */
export function transaction(fn) {
  const database = getDatabase();
  database.run('BEGIN TRANSACTION');
  try {
    const result = fn();
    database.run('COMMIT');
    saveDatabase();
    return result;
  } catch (error) {
    database.run('ROLLBACK');
    throw error;
  }
}
