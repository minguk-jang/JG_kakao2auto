# Daily News Aggregation System - Naver News API Specification

## Overview

A TypeScript-based serverless application that automatically aggregates Korean economic news from Naver News API, summarizes articles in Korean using Google Gemini API, and delivers summaries via KakaoTalk REST API. Executes daily at 8 AM KST (23:00 UTC) on Vercel as a scheduled cron job.

## Phase Architecture

### Phase 1: Setup
- Initialize Node.js project with TypeScript and tooling
- Configure ESLint, Prettier, Vitest, and development environment
- Establish project structure with src/, tests/, fixtures/

### Phase 2: Foundational Infrastructure
- Core utilities: logger, error handler, retry logic, credential masking
- Environment variable configuration and validation
- Circuit breaker pattern implementation
- Data models and internal contracts

### Phase 3: Daily News Aggregation
- Naver News API integration for Korean economic news
- Article validation and deduplication
- Article categorization by economic sector
- Integration tests for news aggregation pipeline

### Phase 4: Resilience
- Failed delivery handling with retry mechanism (max 3 attempts)
- Exponential backoff strategy
- Graceful degradation on partial failures
- Comprehensive error classification

### Phase 5: API Security
- Secure credential storage and masking
- API key validation and environment setup
- Audit logging for security events
- Safety checks for sensitive data exposure

## Naver News API Integration

### API Endpoint
- **Base URL**: `https://openapi.naver.com/v1/search/news`
- **Method**: GET
- **Response Format**: JSON
- **Authentication**: Headers with Client ID and Client Secret

### Request Format

```
GET https://openapi.naver.com/v1/search/news
Headers:
  X-Naver-Client-Id: {client_id}
  X-Naver-Client-Secret: {client_secret}

Query Parameters:
  query: (Required) Search keyword
  display: (Optional) Number of results per page (1-100, default: 10)
  start: (Optional) Starting position (1-10000, default: 1)
  sort: (Optional) Sort by relevance('sim') or recency('date', default: 'sim')
```

### Response Format

```json
{
  "lastBuildDate": "Mon, 06 Nov 2024 12:00:00 +0900",
  "total": 1234,
  "start": 1,
  "display": 10,
  "items": [
    {
      "title": "<b>기업</b> 뉴스 제목",
      "originallink": "https://example.com/article",
      "link": "https://news.naver.com/main/read.naver?oid=123&aid=456",
      "description": "뉴스 요약 설명",
      "pubDate": "Mon, 06 Nov 2024 12:00:00 +0900"
    }
  ]
}
```

### Field Mapping to Internal Model

| Naver Field | Internal Field | Notes |
|------------|----------------|-------|
| title | title | Remove HTML tags |
| originallink | url | Original article URL |
| link | (ignored) | Naver News URL, not used |
| description | content | Article description/summary |
| pubDate | publishedAt | Convert to ISO 8601 format |
| (generated) | id | MD5 hash of originallink |
| (static) | source | "Naver News" |
| (static) | language | "ko" |
| (from title) | category | Categorized by keywords |

## Data Models

### NewsArticle (Internal)
```typescript
interface NewsArticle {
  id: string;                      // MD5 hash of URL
  title: string;                   // Article headline
  source: string;                  // "Naver News"
  url: string;                     // Original article URL
  publishedAt: string;             // ISO 8601 datetime
  content: string;                 // Article description
  language: 'ko';                  // Always Korean for Naver
  category?: string;               // stocks | forex | business | commodities
}
```

### SummaryArticle
```typescript
interface SummaryArticle {
  originalArticle: NewsArticle;    // Original article data
  summary: string;                 // Korean summary (50-150 chars)
  summaryLanguage: 'ko';           // Always Korean
  summarizedAt: string;            // ISO 8601 datetime
}
```

### DailySummary
```typescript
interface DailySummary {
  id: string;                      // UUID
  date: string;                    // YYYY-MM-DD (KST)
  articles: SummaryArticle[];      // 1-5 summarized articles
  createdAt: string;               // ISO 8601 datetime
  messagePreview: string;          // Plain text preview
  status: 'ready' | 'delivered' | 'failed';
  deliveryAttempts: number;        // 0-3
  lastError?: string;              // Error message if failed
}
```

## Configuration

### Environment Variables

**Required:**
- `KAKAO_TALK_API_KEY`: KakaoTalk REST API Key
- `GEMINI_API_KEY`: Google Gemini API Key
- `NAVER_CLIENT_ID`: Naver News API Client ID
- `NAVER_CLIENT_SECRET`: Naver News API Client Secret

**Optional:**
- `KAKAO_TALK_USER_ID`: KakaoTalk user ID for delivery
- `CRON_SECRET`: Secret for cron endpoint authentication
- `LOG_LEVEL`: Logging level (debug|info|warn|error, default: info)
- `SUPABASE_ENABLED`: Enable Supabase delivery logging (true|false)
- `SUPABASE_URL`: Supabase project URL
- `SUPABASE_KEY`: Supabase API key
- `VERCEL_ENV`: Deployment environment

### Constants (src/config/constants.ts)

```typescript
NEWS_CONFIG = {
  ARTICLES_PER_SUMMARY: 5,
  MIN_ARTICLES: 1,
  MAX_ARTICLE_AGE_HOURS: 24,
}

SUMMARY_CONFIG = {
  MIN_SUMMARY_LENGTH: 50,
  MAX_SUMMARY_LENGTH: 150,
  GEMINI_MODEL: 'gemini-1.5-flash',
  GEMINI_TEMPERATURE: 0.7,
}

KAKAO_TALK_CONFIG = {
  MAX_MESSAGE_LENGTH: 2000,
  API_TIMEOUT_MS: 10000,
}

RETRY_CONFIG = {
  MAX_ATTEMPTS: 3,
  INITIAL_DELAY_MS: 1000,
  BACKOFF_MULTIPLIER: 2,
}

TIMING_CONFIG = {
  EXECUTION_HOUR_KST: 8,
  CRON_EXPRESSION: '0 23 * * *',  // 23:00 UTC = 08:00 KST
  TIMEZONE_OFFSET_HOURS: 9,
}
```

## Execution Flow

### 1. News Aggregation
**Endpoint:** `POST /api/cron` (triggered at 8 AM KST)

**Input:** None (cron-triggered)

**Process:**
1. Validate environment variables
2. Fetch Korean economic news from Naver News API
3. Validate articles (age, fields, URL format)
4. Deduplicate articles by URL hash
5. Categorize articles by keywords
6. Return validated articles

**Output:** Array of NewsArticle objects

**Error Handling:**
- Graceful degradation on partial failures
- Retry with exponential backoff for transient errors
- Circuit breaker for cascading failures

### 2. Summarization
**Input:** Array of NewsArticle objects

**Process:**
1. Call Gemini API for each article
2. Validate summary length (50-150 Korean characters)
3. Stop processing if insufficient summaries generated
4. Collect all SummaryArticle objects

**Output:** Array of SummaryArticle objects

**Constraints:**
- Max 30 seconds per article
- Max 200 output tokens per summary
- Temperature 0.7 for balanced creativity

### 3. Daily Summary Creation
**Input:** Array of SummaryArticle objects

**Process:**
1. Create DailySummary object with date (KST)
2. Include 1-5 articles (limit to max 5)
3. Generate message preview
4. Calculate message size
5. Validate message completeness

**Output:** DailySummary object with status='ready'

**Validation:**
- At least 1 article required
- Total message length ≤ 2000 characters
- All summaries present and valid

### 4. KakaoTalk Delivery
**Input:** DailySummary object

**Process:**
1. Format message with emojis and structure
2. Validate message length
3. Send via KakaoTalk REST API
4. Track delivery status and attempts
5. Retry up to 3 times with backoff

**Output:** HTTP 200 on success, delivery logged

**Message Template:**
```
🌍 오늘의 경제뉴스

• [Source] Summary text... [URL]
• [Source] Summary text... [URL]
...

(Emoji, line breaks, total ≤ 2000 chars)
```

## Article Categorization

Automatically categorized by keyword matching:

| Category | Keywords |
|----------|----------|
| stocks | 주식, stock, 상장, IPO |
| forex | 환율, 원화, currency, forex, 통화 |
| business | 기업, 경영, company, business |
| commodities | 원유, 유가, 가격, commodity |
| business (default) | Any unmatched articles |

## Testing

### Framework: Vitest

### Test Coverage
- Integration tests for complete workflow
- Error handling and retry scenarios
- Credential masking and security
- Article validation and deduplication
- Message formatting and length validation

### Running Tests
```bash
npm test                  # Run all tests
npm run lint             # Run ESLint
npm run format           # Format code with Prettier
```

## API Security & Credentials

### Credential Handling
- API keys stored in environment variables only
- Never logged or exposed in error messages
- Automatic masking in logs (shows last 4 chars)
- Audit mode available for development

### Message Validation
- XSS prevention through message sanitization
- URL validation with regex pattern
- Message length enforcement (max 2000 chars)
- HTML tag removal from Naver titles

## Error Handling & Resilience

### Error Classification
- **Network Errors**: Transient, retryable
- **API Errors**: May be retryable (5xx) or permanent (4xx)
- **Data Errors**: Non-retryable, require manual intervention
- **Config Errors**: Non-retryable, missing environment variables

### Retry Strategy
- Max 3 attempts per operation
- Exponential backoff: 1s → 2s → 4s
- Circuit breaker after 5 consecutive failures
- Reset after 5 minutes of success

### Graceful Degradation
- Partial news fetch failure doesn't stop pipeline
- Missing summaries handled gracefully
- Failed deliveries logged and retried

## Deployment

### Platform: Vercel

### Trigger: Cron Job
- **Time**: 0 23 * * * (UTC) = 8 AM KST
- **Endpoint**: `https://[project].vercel.app/api/cron`
- **Auth**: Optional CRON_SECRET header validation

### Response
- Success: HTTP 200 with execution summary
- Failure: HTTP 500 with error details

## Key Utilities

### Logger
- Structured JSON logging
- Automatic credential masking
- ISO 8601 timestamps
- Context tracking for debugging

### Retry Logic
- Exponential backoff implementation
- Retryable error detection
- Circuit breaker pattern
- Timeout handling

### Error Handler
- Error classification by type
- Retryable flag determination
- Context preservation
- Human-readable messages

## File Structure

```
src/
├── api/
│   └── cron.ts              # Main orchestrator
├── config/
│   └── constants.ts         # Configuration constants
├── contracts/
│   └── internal-api.ts      # TypeScript interfaces
├── models/
│   ├── NewsArticle.ts       # NewsArticle model
│   └── DeliverySummary.ts   # DailySummary model
├── services/
│   ├── newsAggregator.ts    # Naver News API integration
│   ├── summarizer.ts        # Gemini API integration
│   └── kakaoTalkClient.ts   # KakaoTalk delivery
└── utils/
    ├── envConfig.ts         # Environment configuration
    ├── logger.ts            # Structured logging
    ├── retryLogic.ts        # Retry and circuit breaker
    ├── errorHandler.ts      # Error classification
    └── credentialMasking.ts # API key masking

tests/
├── fixtures/
│   └── naverNews.fixture.ts # Mock Naver API responses
└── integration.test.ts      # Workflow tests
```

## Summary

This system provides reliable, secure daily Korean economic news delivery through:

1. **Naver News API** for Korean economic news aggregation
2. **Google Gemini API** for intelligent summarization
3. **KakaoTalk REST API** for reliable message delivery
4. **TypeScript** for type safety and maintainability
5. **Vercel Cron** for scheduled execution
6. **Comprehensive error handling** for production reliability
7. **Security best practices** for API credential protection
