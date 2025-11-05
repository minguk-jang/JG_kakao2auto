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
 * KakaoTalk API Response
 */
export interface KakaoTalkResponse {
  result_code: number; // 0 = success, others = error
  msg: string; // Response message
  request_id?: string; // Request ID for tracking
}

/**
 * Gemini API Response
 */
export interface GeminiResponse {
  candidates: Array<{
    content: {
      parts: Array<{
        text: string;
      }>;
    };
    finishReason: string;
  }>;
}

/**
 * NewsAPI Response
 */
export interface NewsAPIResponse {
  status: string;
  totalResults: number;
  articles: Array<{
    source: {
      id: string | null;
      name: string;
    };
    author: string | null;
    title: string;
    description: string | null;
    url: string;
    urlToImage: string | null;
    publishedAt: string;
    content: string | null;
  }>;
}

/**
 * Naver News API Response
 */
export interface NaverNewsResponse {
  lastBuildDate: string;
  total: number;
  start: number;
  display: number;
  items: Array<{
    title: string;                // HTML tags may be present
    originallink: string;         // Original article URL
    link: string;                 // Naver News URL
    description: string;          // Article description
    pubDate: string;              // RFC 2822 format
  }>;
}

/**
 * Service Dependencies (for constructor injection)
 */
export interface ServiceDependencies {
  envConfig: {
    kakaoTalkApiKey: string;
    geminiApiKey: string;
    newsApiKey?: string;
  };
  logger: {
    debug(message: string, context?: Record<string, unknown>): void;
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
    error(message: string, error?: Error, context?: Record<string, unknown>): void;
  };
}
