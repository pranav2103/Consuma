import axios from 'axios';
import pLimit from 'p-limit';
import { logger } from '../utils/logger.js';
import { config } from '../config.js';
import { RunModel, AttemptModel } from '../models/index.js';

/**
 * Request Executor - executes HTTP requests with concurrency control
 */
export class Executor {
  constructor() {
    this.limit = pLimit(config.maxConcurrentRequests);
    this.activeRequests = 0;
  }

  /**
   * Execute a request for a run
   * @param {Object} run - Run object
   * @param {Object} target - Target object
   */
  async execute(run, target) {
    return this.limit(async () => {
      this.activeRequests++;
      const startTime = Date.now();
      
      try {
        // Mark run as running
        const started = RunModel.start(run.id);
        if (!started) {
          logger.warn(`Run ${run.id} is already running or completed`);
          return;
        }

        logger.info({ runId: run.id, url: target.url, method: target.method }, 'Executing request');

        // Prepare request config
        const requestConfig = {
          method: target.method,
          url: target.url,
          headers: target.headers || {},
          timeout: target.timeout_ms || config.defaultTimeoutMs,
          validateStatus: () => true, // Don't throw on any status code
        };

        // Add body if present
        if (target.body_template && ['POST', 'PUT', 'PATCH'].includes(target.method)) {
          requestConfig.data = target.body_template;
          
          // Set content-type if not already set
          if (!requestConfig.headers['Content-Type'] && !requestConfig.headers['content-type']) {
            // Try to detect JSON
            try {
              JSON.parse(target.body_template);
              requestConfig.headers['Content-Type'] = 'application/json';
            } catch {
              requestConfig.headers['Content-Type'] = 'text/plain';
            }
          }
        }

        // Execute request
        let response;
        let errorType = 'none';
        let statusCode = null;
        let responseSize = 0;
        let responseSnapshot = null;

        try {
          response = await axios(requestConfig);
          statusCode = response.status;
          
          // Calculate response size
          if (response.data) {
            const dataStr = typeof response.data === 'string' 
              ? response.data 
              : JSON.stringify(response.data);
            responseSize = Buffer.byteLength(dataStr, 'utf8');
            
            // Truncate response for storage (max 10KB)
            responseSnapshot = dataStr.length > 10240 
              ? dataStr.substring(0, 10240) + '...[truncated]'
              : dataStr;
          }

          // Classify error type based on status code
          if (statusCode >= 500) {
            errorType = '5xx';
          } else if (statusCode >= 400) {
            errorType = '4xx';
          }

        } catch (error) {
          errorType = this._classifyError(error);
          logger.warn({ runId: run.id, error: error.message, errorType }, 'Request failed');
        }

        const latencyMs = Date.now() - startTime;

        // Create attempt record
        const requestSnapshot = JSON.stringify({
          method: target.method,
          url: target.url,
          headers: target.headers,
          body: target.body_template ? '[body present]' : null,
        });

        AttemptModel.create({
          run_id: run.id,
          status_code: statusCode,
          error_type: errorType,
          latency_ms: latencyMs,
          response_size: responseSize,
          request_snapshot: requestSnapshot,
          response_snapshot: responseSnapshot ? JSON.stringify({ body: responseSnapshot }) : null,
        });

        // Mark run as complete or failed
        if (errorType === 'none') {
          RunModel.complete(run.id);
          logger.info({ runId: run.id, statusCode, latencyMs }, 'Request completed successfully');
        } else {
          RunModel.fail(run.id);
          logger.warn({ runId: run.id, statusCode, errorType, latencyMs }, 'Request failed');
        }

      } catch (error) {
        logger.error({ error, runId: run.id }, 'Unexpected error during execution');
        RunModel.fail(run.id);
        
        // Create attempt record for unexpected errors
        AttemptModel.create({
          run_id: run.id,
          error_type: 'connection',
          latency_ms: Date.now() - startTime,
          request_snapshot: JSON.stringify({
            method: target.method,
            url: target.url,
            error: error.message,
          }),
        });
      } finally {
        this.activeRequests--;
      }
    });
  }

  /**
   * Classify an Axios error into an error type
   * @param {Error} error - Axios error
   * @returns {string} Error type
   */
  _classifyError(error) {
    if (error.code) {
      switch (error.code) {
        case 'ECONNABORTED':
        case 'ETIMEDOUT':
        case 'ESOCKETTIMEDOUT':
          return 'timeout';
        
        case 'ENOTFOUND':
        case 'EAI_AGAIN':
          return 'dns';
        
        case 'ECONNREFUSED':
        case 'ECONNRESET':
        case 'EPIPE':
        case 'EHOSTUNREACH':
        case 'ENETUNREACH':
          return 'connection';
      }
    }

    // Check for timeout in error message
    if (error.message && error.message.toLowerCase().includes('timeout')) {
      return 'timeout';
    }

    // Default to connection error
    return 'connection';
  }

  /**
   * Get executor status
   * @returns {Object} Status info
   */
  getStatus() {
    return {
      maxConcurrent: config.maxConcurrentRequests,
      activeRequests: this.activeRequests,
      pendingCount: this.limit.pendingCount,
    };
  }
}
