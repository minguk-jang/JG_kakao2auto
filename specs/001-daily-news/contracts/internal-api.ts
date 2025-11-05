/**
 * Internal Service Contracts
 *
 * Defines the interfaces and data structures used internally
 * between services (newsAggregator, summarizer, kakaoTalkClient, etc.)
 */

/**
 * NewsArticle Contract
 * Represents a raw news article fetched from external sources
 */
export interface NewsArticle {
  id: string; // Unique identifier (URL hash or source ID)
  title: string; // Article headline
  source: string; // News organization name
  url: string; // Direct link to article (unique per day)
  publishedAt: string; // ISO 8601 datetime
  content: string; // Full text or summary from source
  language: 'ko' | 'en'; // Original article language
  category?: string; // Economic news category
}

/**
 * SummaryArticle Contract
 * Represents a news article with Korean summary
 */
export interface SummaryArticle {
  originalArticle: NewsArticle;
  summary: string; // Korean summary (50-150 characters)
  summaryLanguage: 'ko'; // Always Korean
  summarizedAt: string; // ISO 8601 datetime
}

/**
 * DailySummary Contract
 * Complete daily news summary ready for delivery
 */
export interface DailySummary {
  id: string; // UUID
  date: string; // YYYY-MM-DD (KST)
  articles: SummaryArticle[]; // 1-5 articles
  createdAt: string; // ISO 8601 datetime
  messagePreview: string; // Plain text preview
  status: 'ready' | 'delivered' | 'failed';
  deliveryAttempts: number; // 0-3
  lastError?: string; // Error message if failed
}

/**
 * DeliveryLog Contract
 * Historical record of delivery attempt (optional Supabase)
 */
export interface DeliveryLog {
  id: string; // UUID
  dailySummaryId: string; // Reference to DailySummary
  date: string; // YYYY-MM-DD (KST)
  status: 'success' | 'failed' | 'retried';
  attemptNumber: 1 | 2 | 3;
  errorMessage?: string; // If failed
  responseStatus?: number; // HTTP status from KakaoTalk API
  createdAt: string; // ISO 8601 datetime
  duration: number; // Milliseconds
}

/**
 * Service Error Contract
 * Structured error responses from services
 */
export interface ServiceError {
  code: string; // Error code (e.g., "NEWS_FETCH_FAILED", "GEMINI_API_ERROR")
  message: string; // Human readable message
  originalError?: Error; // Underlying error
  retryable: boolean; // Whether operation can be retried
  context?: Record<string, unknown>; // Additional context
}

/**
 * Retry Configuration
 */
export interface RetryConfig {
  maxAttempts: number; // Max 3
  initialDelayMs: number; // Initial backoff delay
  backoffMultiplier: number; // Exponential backoff multiplier
  maxDelayMs: number; // Max delay between retries
}

/**
 * Environment Configuration
 */
export interface EnvironmentConfig {
  kakaoTalkApiKey: string; // From .env
  geminiApiKey: string; // From .env
  newsApiKey?: string; // From .env (optional for NewsAPI)
  vercelEnv: 'development' | 'production' | 'preview';
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  supabaseEnabled: boolean; // Feature flag for optional database
  supabaseUrl?: string; // From .env if enabled
  supabaseKey?: string; // From .env if enabled
}

/**
 * Logger Contract
 */
export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, error?: Error, context?: Record<string, unknown>): void;
}
