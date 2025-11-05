import { getEnvConfig } from './envConfig';
import {
  maskSensitiveObject,
  maskSensitiveString,
  createSafeErrorMessage,
  auditContextForCredentials,
} from './credentialMasking';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Structured Logger
 *
 * Provides formatted, consistent logging with support for different log levels.
 * Never logs sensitive information (API keys, credentials).
 * Automatically masks all credentials using credentialMasking utility.
 */

interface LogContext {
  [key: string]: unknown;
}

class Logger {
  private logLevel: LogLevel;
  private enableCredentialAudit: boolean;

  constructor(initialLogLevel?: LogLevel, enableCredentialAudit?: boolean) {
    try {
      const config = getEnvConfig();
      this.logLevel = initialLogLevel || config.logLevel;
    } catch {
      // If env config fails, default to info
      this.logLevel = initialLogLevel || 'info';
    }
    // Enable audit by default in development, disable in production
    this.enableCredentialAudit = enableCredentialAudit !== false;
  }

  /**
   * Mask sensitive values in context objects using credentialMasking utility
   */
  private maskSensitiveData(context?: LogContext): LogContext | undefined {
    if (!context) return undefined;

    // Use the comprehensive masking utility
    const masked = maskSensitiveObject(context);

    // In development, audit for exposed credentials
    if (this.enableCredentialAudit && process.env.NODE_ENV !== 'production') {
      const audit = auditContextForCredentials(context);
      if (!audit.safe) {
        console.error(
          '[SECURITY WARNING] Exposed credentials detected in log context:',
          audit.exposedFields
        );
      }
    }

    return masked;
  }

  /**
   * Sanitize error messages and stack traces
   */
  private sanitizeError(error: Error | unknown): string {
    return createSafeErrorMessage(error);
  }

  /**
   * Check if a log level should be shown
   */
  private shouldLog(level: LogLevel): boolean {
    const levels = { debug: 0, info: 1, warn: 2, error: 3 };
    return levels[level] >= levels[this.logLevel];
  }

  /**
   * Format timestamp in ISO 8601
   */
  private getTimestamp(): string {
    return new Date().toISOString();
  }

  /**
   * Format log output
   */
  private formatLog(level: LogLevel, message: string, context?: LogContext): string {
    const timestamp = this.getTimestamp();
    const maskedContext = this.maskSensitiveData(context);
    const contextStr = maskedContext ? ` | ${JSON.stringify(maskedContext)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${contextStr}`;
  }

  debug(message: string, context?: LogContext): void {
    if (this.shouldLog('debug')) {
      console.log(this.formatLog('debug', message, context));
    }
  }

  info(message: string, context?: LogContext): void {
    if (this.shouldLog('info')) {
      console.log(this.formatLog('info', message, context));
    }
  }

  warn(message: string, context?: LogContext): void {
    if (this.shouldLog('warn')) {
      console.warn(this.formatLog('warn', message, context));
    }
  }

  error(message: string, error?: Error, context?: LogContext): void {
    if (this.shouldLog('error')) {
      let errorInfo = '';
      if (error) {
        const sanitizedMessage = this.sanitizeError(error);
        errorInfo = ` | Error: ${sanitizedMessage}`;
        if (error.stack && process.env.LOG_LEVEL === 'debug') {
          const sanitizedStack = maskSensitiveString(error.stack);
          errorInfo += ` | Stack: ${sanitizedStack}`;
        }
      }
      console.error(this.formatLog('error', message, context) + errorInfo);
    }
  }

  /**
   * Set log level
   */
  setLogLevel(level: LogLevel): void {
    this.logLevel = level;
  }

  /**
   * Get current log level
   */
  getLogLevel(): LogLevel {
    return this.logLevel;
  }
}

// Export singleton instance
export const logger = new Logger();
