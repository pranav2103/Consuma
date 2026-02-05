// Configuration for the API Scheduler

export const config = {
  // Server settings
  port: process.env.PORT || 3000,
  host: process.env.HOST || '0.0.0.0',

  // Database settings
  dbPath: process.env.DB_PATH || './data/scheduler.db',

  // Scheduler settings
  schedulerTickMs: parseInt(process.env.SCHEDULER_TICK_MS, 10) || 1000,
  
  // Executor settings
  maxConcurrentRequests: parseInt(process.env.MAX_CONCURRENT_REQUESTS, 10) || 10,
  defaultTimeoutMs: parseInt(process.env.DEFAULT_TIMEOUT_MS, 10) || 30000,

  // Logging
  logLevel: process.env.LOG_LEVEL || 'info',
};
