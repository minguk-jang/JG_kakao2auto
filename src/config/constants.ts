/**
 * Configuration Constants
 *
 * Centralized constants for the daily news delivery system
 */

/**
 * News Configuration
 */
export const NEWS_CONFIG = {
  // Number of articles to fetch and deliver
  ARTICLES_PER_SUMMARY: 5,

  // Minimum articles needed for valid summary
  MIN_ARTICLES: 1,

  // News sources to fetch from
  SOURCES: {
    KOREAN: ['naver-news'],
    INTERNATIONAL: [],  // Currently using only Naver for Korean news
  },

  // Categories to filter for economic news
  CATEGORIES: ['business', 'stocks', 'forex', 'commodities'],

  // Maximum age of articles to consider (in hours)
  MAX_ARTICLE_AGE_HOURS: 24,
};

/**
 * Summary Configuration
 */
export const SUMMARY_CONFIG = {
  // Summary length constraints (Korean characters)
  MIN_SUMMARY_LENGTH: 50,
  MAX_SUMMARY_LENGTH: 150,

  // Gemini API configuration
  GEMINI_MODEL: 'gemini-1.5-flash',
  GEMINI_TEMPERATURE: 0.7,
  GEMINI_TOP_P: 0.95,
  GEMINI_TOP_K: 40,
  GEMINI_MAX_OUTPUT_TOKENS: 200,

  // Summary generation timeout (milliseconds)
  SUMMARY_TIMEOUT_MS: 30000,

  // Language for output
  LANGUAGE: 'ko',
};

/**
 * KakaoTalk Configuration
 */
export const KAKAO_TALK_CONFIG = {
  // API endpoint
  BASE_URL: 'https://kapi.kakao.com',
  ENDPOINT: '/v2/api/talk/memo/default/send',

  // Message constraints
  MAX_MESSAGE_LENGTH: 2000,

  // API timeout (milliseconds)
  API_TIMEOUT_MS: 10000,

  // Rate limiting
  RATE_LIMIT_PER_DAY: 1000,
};

/**
 * Retry Configuration
 */
export const RETRY_CONFIG = {
  MAX_ATTEMPTS: 3,
  INITIAL_DELAY_MS: 1000, // 1 second
  BACKOFF_MULTIPLIER: 2, // Exponential: 1s, 2s, 4s
  MAX_DELAY_MS: 8000, // Cap at 8 seconds
};

/**
 * Circuit Breaker Configuration
 */
export const CIRCUIT_BREAKER_CONFIG = {
  FAILURE_THRESHOLD: 5, // Open after 5 consecutive failures
  RESET_TIMEOUT_MS: 300000, // 5 minutes
};

/**
 * Timing Configuration
 */
export const TIMING_CONFIG = {
  // Daily execution time in KST
  EXECUTION_HOUR_KST: 8,
  EXECUTION_MINUTE_KST: 0,

  // Vercel Cron expression (UTC time)
  // 0 23 * * * = 23:00 UTC = 08:00 KST (UTC+9)
  CRON_EXPRESSION: '0 23 * * *',

  // Timezone offset from UTC
  TIMEZONE_OFFSET_HOURS: 9, // KST = UTC+9

  // Overall execution timeout (milliseconds)
  EXECUTION_TIMEOUT_MS: 300000, // 5 minutes
};

/**
 * Message Template Configuration
 */
export const MESSAGE_TEMPLATE = {
  HEADER_EMOJI: '🌍',
  HEADER_TEXT: '오늘의 경제뉴스',
  LINE_BREAK: '\n',
  ARTICLE_PREFIX: '• ',
  ARTICLE_FORMAT: '[{source}] {summary} {url}',
  EMPTY_RESULT_MESSAGE: '오늘은 주요 경제뉴스가 없습니다.',
};

/**
 * Validation Rules
 */
export const VALIDATION_RULES = {
  // URL validation pattern
  URL_PATTERN: /^https?:\/\/.+/,

  // Article title max length
  TITLE_MAX_LENGTH: 500,

  // Source name max length
  SOURCE_MAX_LENGTH: 100,

  // Category max length
  CATEGORY_MAX_LENGTH: 50,

  // Valid language codes
  VALID_LANGUAGES: ['ko', 'en'],

  // Valid delivery statuses
  VALID_STATUSES: ['ready', 'delivered', 'failed'],
};

/**
 * Error Messages
 */
export const ERROR_MESSAGES = {
  // Environment errors
  ENV_MISSING_KEY: 'Missing required environment variable: {key}',
  ENV_INVALID_VALUE: 'Invalid environment variable value: {key}',

  // News fetching errors
  NEWS_FETCH_FAILED: 'Failed to fetch news articles',
  NEWS_SOURCE_UNAVAILABLE: 'News source unavailable: {source}',
  NO_ARTICLES_FOUND: 'No articles found from any source',
  INSUFFICIENT_ARTICLES: 'Insufficient articles: got {count}, need {min}',

  // Summarization errors
  SUMMARY_GENERATION_FAILED: 'Failed to generate summary for article',
  SUMMARY_INVALID_LENGTH:
    'Generated summary has invalid length (expected {min}-{max}, got {actual})',
  GEMINI_API_ERROR: 'Gemini API error: {message}',

  // Delivery errors
  MESSAGE_FORMATTING_FAILED: 'Failed to format message',
  KAKAO_TALK_API_ERROR: 'KakaoTalk API error: {message}',
  MESSAGE_TOO_LONG: 'Message exceeds maximum length ({max} characters)',

  // Validation errors
  INVALID_ARTICLE: 'Invalid article: {reason}',
  INVALID_URL: 'Invalid article URL format',
  ARTICLE_DUPLICATE: "Duplicate article (URL already in today's summary)",

  // Unknown error
  UNKNOWN: 'An unknown error occurred',
};

/**
 * Debug Flags
 */
export const DEBUG = {
  // Log all API requests and responses
  LOG_API_CALLS: process.env.DEBUG_API_CALLS === 'true',

  // Use mock data instead of real API calls
  USE_MOCK_DATA: process.env.USE_MOCK_DATA === 'true',

  // Skip sending to KakaoTalk (for testing)
  SKIP_KAKAO_TALK_SEND: process.env.SKIP_KAKAO_TALK_SEND === 'true',

  // Print execution timing details
  VERBOSE_TIMING: process.env.VERBOSE_TIMING === 'true',
};

/**
 * Environment Variable Validation
 */
export const ENV_VALIDATION = {
  // Required environment variables
  REQUIRED: [
    'KAKAO_TALK_API_KEY',
    'GEMINI_API_KEY',
  ],

  // Optional environment variables
  OPTIONAL: [
    'NAVER_CLIENT_ID',
    'NAVER_CLIENT_SECRET',
    'SUPABASE_ENABLED',
    'SUPABASE_URL',
    'SUPABASE_KEY',
    'LOG_LEVEL',
    'CRON_SECRET',
    'KAKAO_TALK_USER_ID',
  ],

  // Validation rules for specific variables
  RULES: {
    KAKAO_TALK_API_KEY: {
      minLength: 10,
      pattern: /^[a-zA-Z0-9_\-\.]+$/,
      description: 'Valid KakaoTalk API key format',
    },
    GEMINI_API_KEY: {
      minLength: 10,
      pattern: /^[a-zA-Z0-9_\-]+$/,
      description: 'Valid Gemini API key format',
    },
    NAVER_CLIENT_ID: {
      minLength: 10,
      pattern: /^[a-zA-Z0-9_\-\.]+$/,
      description: 'Valid Naver Client ID format',
    },
    NAVER_CLIENT_SECRET: {
      minLength: 10,
      pattern: /^[a-zA-Z0-9_\-\.]+$/,
      description: 'Valid Naver Client Secret format',
    },
    LOG_LEVEL: {
      enum: ['debug', 'info', 'warn', 'error'],
      description: 'Valid log level',
    },
    SUPABASE_ENABLED: {
      enum: ['true', 'false'],
      description: 'Boolean value as string',
    },
  },
};

/**
 * Validate environment variables
 * Returns validation result with any errors found
 */
export function validateEnvironmentVariables(): {
  valid: boolean;
  errors: Array<{ key: string; message: string }>;
  warnings: Array<{ key: string; message: string }>;
} {
  const errors: Array<{ key: string; message: string }> = [];
  const warnings: Array<{ key: string; message: string }> = [];

  // Check required variables
  for (const key of ENV_VALIDATION.REQUIRED) {
    const value = process.env[key];

    if (!value) {
      errors.push({
        key,
        message: `Required environment variable is missing: ${key}`,
      });
      continue;
    }

    if (!value.trim()) {
      errors.push({
        key,
        message: `Environment variable ${key} is empty`,
      });
      continue;
    }

    // Check validation rules
    const rules = (ENV_VALIDATION.RULES as any)[key];
    if (rules) {
      if (rules.minLength && value.length < rules.minLength) {
        errors.push({
          key,
          message: `${key} must be at least ${rules.minLength} characters long`,
        });
      }

      if (rules.pattern && !rules.pattern.test(value)) {
        errors.push({
          key,
          message: `${key} format is invalid (${rules.description})`,
        });
      }

      if (rules.enum && !rules.enum.includes(value)) {
        errors.push({
          key,
          message: `${key} must be one of: ${rules.enum.join(', ')}`,
        });
      }
    }
  }

  // Check optional variables (warn if invalid)
  for (const key of ENV_VALIDATION.OPTIONAL) {
    const value = process.env[key];

    if (!value) {
      continue; // Optional, so skip if not set
    }

    const rules = (ENV_VALIDATION.RULES as any)[key];
    if (rules) {
      if (rules.minLength && value.length < rules.minLength) {
        warnings.push({
          key,
          message: `${key} should be at least ${rules.minLength} characters long`,
        });
      }

      if (rules.pattern && !rules.pattern.test(value)) {
        warnings.push({
          key,
          message: `${key} format may be invalid (${rules.description})`,
        });
      }

      if (rules.enum && !rules.enum.includes(value)) {
        warnings.push({
          key,
          message: `${key} should be one of: ${rules.enum.join(', ')} (got: ${value})`,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
