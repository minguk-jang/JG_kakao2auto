import { logger } from './logger';

/**
 * Retry Logic with Exponential Backoff & Circuit Breaker
 *
 * Implements exponential backoff retry strategy for transient failures.
 * Includes circuit breaker to prevent cascading failures.
 */

export interface RetryConfig {
  maxAttempts: number; // Max 3
  initialDelayMs: number; // Initial delay in milliseconds
  backoffMultiplier: number; // Exponential backoff multiplier
  maxDelayMs: number; // Maximum delay between retries
}

export interface RetryResult<T> {
  success: boolean;
  data?: T;
  error?: Error;
  attempts: number;
  totalTimeMs: number;
}

/**
 * Default retry configuration
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  initialDelayMs: 1000, // 1 second
  backoffMultiplier: 2, // 1s, 2s, 4s
  maxDelayMs: 8000, // Cap at 8 seconds
};

/**
 * Check if an error is retryable
 */
export function isRetryableError(error: unknown): boolean {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();

    // Network errors (retryable)
    if (
      message.includes('timeout') ||
      message.includes('econnrefused') ||
      message.includes('econnreset') ||
      message.includes('etimedout') ||
      message.includes('network error')
    ) {
      return true;
    }

    // Check if it's an axios error with specific status codes
    const axiosError = error as any;
    if (axiosError.response?.status) {
      const status = axiosError.response.status;
      // Retryable status codes: 429 (rate limit), 500-599 (server errors)
      return status === 429 || (status >= 500 && status < 600);
    }
  }

  return false;
}

/**
 * Execute function with exponential backoff retry
 *
 * @param fn - Async function to execute
 * @param config - Retry configuration
 * @param operationName - Name of operation (for logging)
 * @returns RetryResult with success/failure details
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {},
  operationName: string = 'Operation'
): Promise<RetryResult<T>> {
  const finalConfig = { ...DEFAULT_RETRY_CONFIG, ...config };
  const startTime = Date.now();
  let lastError: Error | undefined;
  let currentDelay = finalConfig.initialDelayMs;

  for (let attempt = 1; attempt <= finalConfig.maxAttempts; attempt++) {
    try {
      logger.debug(`${operationName}: Attempt ${attempt}/${finalConfig.maxAttempts}`);
      const result = await fn();

      const totalTimeMs = Date.now() - startTime;
      logger.info(`${operationName}: Success on attempt ${attempt}`, {
        totalTimeMs,
      });

      return {
        success: true,
        data: result,
        attempts: attempt,
        totalTimeMs,
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      const isRetryable = isRetryableError(error);
      const isLastAttempt = attempt === finalConfig.maxAttempts;

      logger.warn(`${operationName}: Attempt ${attempt} failed`, {
        error: lastError.message,
        retryable: isRetryable,
        isLastAttempt,
      });

      // If not retryable or last attempt, fail immediately
      if (!isRetryable || isLastAttempt) {
        const totalTimeMs = Date.now() - startTime;
        return {
          success: false,
          error: lastError,
          attempts: attempt,
          totalTimeMs,
        };
      }

      // Wait before retrying with exponential backoff
      const delay = Math.min(
        currentDelay,
        finalConfig.maxDelayMs
      );

      logger.debug(`${operationName}: Retrying in ${delay}ms`, {
        attempt,
        delay,
      });

      await new Promise((resolve) => setTimeout(resolve, delay));
      currentDelay *= finalConfig.backoffMultiplier;
    }
  }

  // Should not reach here, but handle just in case
  const totalTimeMs = Date.now() - startTime;
  return {
    success: false,
    error: lastError || new Error('Unknown error'),
    attempts: finalConfig.maxAttempts,
    totalTimeMs,
  };
}

/**
 * Circuit Breaker State
 */
type CircuitState = 'closed' | 'open' | 'half-open';

interface CircuitBreakerConfig {
  failureThreshold: number; // Open after N consecutive failures
  resetTimeoutMs: number; // Reset after N milliseconds
}

/**
 * Simple Circuit Breaker implementation
 */
export class CircuitBreaker {
  private state: CircuitState = 'closed';
  private failureCount = 0;
  private lastFailureTime: number | null = null;
  private config: CircuitBreakerConfig;

  constructor(config: Partial<CircuitBreakerConfig> = {}) {
    this.config = {
      failureThreshold: config.failureThreshold || 5,
      resetTimeoutMs: config.resetTimeoutMs || 60000, // 1 minute
    };
  }

  /**
   * Check if request should be allowed
   */
  canExecute(): boolean {
    if (this.state === 'closed') {
      return true;
    }

    if (this.state === 'open') {
      // Check if reset timeout has elapsed
      if (
        this.lastFailureTime &&
        Date.now() - this.lastFailureTime >= this.config.resetTimeoutMs
      ) {
        this.state = 'half-open';
        logger.info('Circuit breaker: transitioning to half-open');
        return true;
      }
      return false;
    }

    // half-open state: allow request
    return true;
  }

  /**
   * Record success
   */
  recordSuccess(): void {
    if (this.state === 'half-open') {
      this.state = 'closed';
      this.failureCount = 0;
      logger.info('Circuit breaker: transitioned to closed');
    }
  }

  /**
   * Record failure
   */
  recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.config.failureThreshold) {
      this.state = 'open';
      logger.warn('Circuit breaker: opened due to failure threshold', {
        failureCount: this.failureCount,
        threshold: this.config.failureThreshold,
      });
    }
  }

  /**
   * Get current state
   */
  getState(): CircuitState {
    return this.state;
  }

  /**
   * Reset circuit breaker
   */
  reset(): void {
    this.state = 'closed';
    this.failureCount = 0;
    this.lastFailureTime = null;
    logger.info('Circuit breaker: manually reset');
  }
}
