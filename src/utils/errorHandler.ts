import { logger } from './logger';
import { ServiceError } from '../contracts/internal-api';
import { ERROR_MESSAGES } from '../config/constants';

/**
 * Error Handler
 *
 * Classifies errors as retryable or permanent.
 * Provides structured error responses.
 */

/**
 * Error Classification
 */
export enum ErrorType {
  // Network/transient errors
  NETWORK_TIMEOUT = 'NETWORK_TIMEOUT',
  CONNECTION_REFUSED = 'CONNECTION_REFUSED',
  RATE_LIMIT = 'RATE_LIMIT',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',

  // API errors
  INVALID_API_KEY = 'INVALID_API_KEY',
  INVALID_REQUEST = 'INVALID_REQUEST',
  API_ERROR = 'API_ERROR',

  // Data errors
  INVALID_DATA = 'INVALID_DATA',
  MISSING_FIELD = 'MISSING_FIELD',

  // Configuration errors
  MISSING_CONFIG = 'MISSING_CONFIG',
  INVALID_CONFIG = 'INVALID_CONFIG',

  // Business logic errors
  NO_DATA_AVAILABLE = 'NO_DATA_AVAILABLE',
  INSUFFICIENT_DATA = 'INSUFFICIENT_DATA',

  // Unknown errors
  UNKNOWN = 'UNKNOWN',
}

/**
 * Classify HTTP status code
 */
export function classifyHttpStatus(status: number): ErrorType {
  if (status === 401 || status === 403) {
    return ErrorType.INVALID_API_KEY;
  }
  if (status === 400) {
    return ErrorType.INVALID_REQUEST;
  }
  if (status === 429) {
    return ErrorType.RATE_LIMIT;
  }
  if (status >= 500 && status < 600) {
    return ErrorType.SERVICE_UNAVAILABLE;
  }
  return ErrorType.API_ERROR;
}

/**
 * Classify error by type
 */
export function classifyError(error: unknown): ErrorType {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();

    // Network errors
    if (message.includes('timeout') || message.includes('etimedout')) {
      return ErrorType.NETWORK_TIMEOUT;
    }
    if (message.includes('econnrefused')) {
      return ErrorType.CONNECTION_REFUSED;
    }
    if (message.includes('rate limit')) {
      return ErrorType.RATE_LIMIT;
    }
    if (message.includes('unavailable') || message.includes('service unavailable')) {
      return ErrorType.SERVICE_UNAVAILABLE;
    }

    // API errors
    if (message.includes('401') || message.includes('unauthorized')) {
      return ErrorType.INVALID_API_KEY;
    }
    if (message.includes('400') || message.includes('bad request')) {
      return ErrorType.INVALID_REQUEST;
    }

    // Data errors
    if (message.includes('invalid') || message.includes('malformed')) {
      return ErrorType.INVALID_DATA;
    }
    if (message.includes('missing') || message.includes('not found')) {
      return ErrorType.MISSING_FIELD;
    }

    // Check for axios error response
    const axiosError = error as any;
    if (axiosError.response?.status) {
      return classifyHttpStatus(axiosError.response.status);
    }
  }

  return ErrorType.UNKNOWN;
}

/**
 * Check if error is retryable
 */
export function isRetryableError(errorType: ErrorType): boolean {
  const retryableTypes = [
    ErrorType.NETWORK_TIMEOUT,
    ErrorType.CONNECTION_REFUSED,
    ErrorType.RATE_LIMIT,
    ErrorType.SERVICE_UNAVAILABLE,
  ];

  return retryableTypes.includes(errorType);
}

/**
 * Create structured error response
 */
export function createServiceError(
  error: unknown,
  operation: string = 'Unknown operation',
  context?: Record<string, unknown>
): ServiceError {
  const errorType = classifyError(error);
  const retryable = isRetryableError(errorType);

  const originalError = error instanceof Error ? error : new Error(String(error));

  let message = originalError.message;
  if (!message || message.length === 0) {
    message = ERROR_MESSAGES.UNKNOWN || 'Unknown error occurred';
  }

  logger.warn(`Error in ${operation}`, {
    errorType,
    message,
    retryable,
    context,
  });

  return {
    code: errorType,
    message: `${operation} failed: ${message}`,
    originalError,
    retryable,
    context,
  };
}

/**
 * Handle and log service errors
 */
export function handleServiceError(
  error: unknown,
  operation: string = 'Unknown operation',
  context?: Record<string, unknown>
): ServiceError {
  const serviceError = createServiceError(error, operation, context);

  logger.error(`${operation} error`, serviceError.originalError, {
    errorCode: serviceError.code,
    retryable: serviceError.retryable,
    context: serviceError.context,
  });

  return serviceError;
}

/**
 * Validate required fields
 */
export function validateRequired(
  obj: Record<string, unknown>,
  requiredFields: string[]
): void {
  const missing: string[] = [];

  for (const field of requiredFields) {
    if (obj[field] === undefined || obj[field] === null) {
      missing.push(field);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required fields: ${missing.join(', ')}`
    );
  }
}

/**
 * Safe JSON parse with error handling
 */
export function safeJsonParse<T>(
  jsonString: string,
  defaultValue: T
): T {
  try {
    return JSON.parse(jsonString) as T;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn('Failed to parse JSON', {
      error: errorMessage,
    });
    return defaultValue;
  }
}

/**
 * Create error response for API
 */
export function createErrorResponse(
  error: ServiceError,
  statusCode: number = 500
): { statusCode: number; body: string } {
  return {
    statusCode,
    body: JSON.stringify({
      status: 'error',
      code: error.code,
      message: error.message,
      retryable: error.retryable,
    }),
  };
}
