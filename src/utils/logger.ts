import { getEnvConfig } from './envConfig';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Structured Logger
 *
 * Provides formatted, consistent logging with support for different log levels.
 * Never logs sensitive information (API keys, credentials).
 */

interface LogContext {
  [key: string]: unknown;
}

class Logger {
  private logLevel: LogLevel;

  constructor(initialLogLevel?: LogLevel) {
    try {
      const config = getEnvConfig();
      this.logLevel = initialLogLevel || config.logLevel;
    } catch {
      // If env config fails, default to info
      this.logLevel = initialLogLevel || 'info';
    }
  }

  /**
   * Mask sensitive values in context objects
   */
  private maskSensitiveData(context?: LogContext): LogContext | undefined {
    if (!context) return undefined;

    const sensitiveKeys = [
      'apiKey',
      'api_key',
      'KAKAO_TALK_API_KEY',
      'GEMINI_API_KEY',
      'NEWS_API_KEY',
      'token',
      'authorization',
      'password',
      'secret',
      'supabaseKey',
    ];

    const masked = { ...context };

    for (const key of sensitiveKeys) {
      if (key in masked && typeof masked[key] === 'string') {
        const value = masked[key] as string;
        if (value.length > 4) {
          masked[key] = `${value.substring(0, 4)}****`;
        } else {
          masked[key] = '****';
        }
      }
    }

    return masked;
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
        errorInfo = ` | Error: ${error.message}`;
        if (error.stack && process.env.LOG_LEVEL === 'debug') {
          errorInfo += ` | Stack: ${error.stack}`;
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
