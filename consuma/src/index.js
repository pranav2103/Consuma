import { createApp } from './app.js';
import { config } from './config.js';
import { logger } from './utils/logger.js';
import { initDatabase, closeDatabase } from './db/index.js';
import routes from './routes/index.js';
import { setSchedulerRef } from './controllers/schedules.js';
import { Scheduler } from './services/scheduler.js';
import { Executor } from './services/executor.js';
import { RecoveryManager } from './services/recovery.js';

// Services
let scheduler = null;
let executor = null;
let server = null;

/**
 * Start the application
 */
async function start() {
  try {
    logger.info('Starting API Scheduler Service');

    // Initialize database
    await initDatabase();

    // Initialize services
    executor = new Executor();
    scheduler = new Scheduler(executor);

    // Set scheduler reference for controllers
    setSchedulerRef(scheduler);

    // Run recovery
    const recoveryManager = new RecoveryManager();
    recoveryManager.recover();

    // Start scheduler
    scheduler.start();

    // Create and start Express app
    const app = createApp(routes);
    
    server = app.listen(config.port, config.host, () => {
      logger.info(`Server running on http://${config.host}:${config.port}`);
      logger.info('API Scheduler Service is ready');
    });

    // Handle graceful shutdown
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);

  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

/**
 * Graceful shutdown
 */
async function shutdown() {
  logger.info('Shutting down gracefully...');

  // Stop accepting new requests
  if (server) {
    server.close(() => {
      logger.info('HTTP server closed');
    });
  }

  // Stop scheduler
  if (scheduler) {
    scheduler.stop();
  }

  // Wait for in-flight requests to complete
  if (executor) {
    const status = executor.getStatus();
    if (status.activeRequests > 0) {
      logger.info(`Waiting for ${status.activeRequests} active requests to complete...`);
      // Give up to 30 seconds for requests to complete
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
  }

  // Close database
  closeDatabase();

  logger.info('Shutdown complete');
  process.exit(0);
}

// Start the application
start();
