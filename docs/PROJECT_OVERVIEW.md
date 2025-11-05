# Daily News Aggregation Project - Comprehensive Overview

## Executive Summary

This is a TypeScript-based serverless Node.js application that automatically aggregates Korean and international economic news daily, summarizes them using Google Gemini API, and delivers the summaries via KakaoTalk. The system runs on Vercel as a scheduled cron job at 8 AM KST daily.

---

## 1. PROJECT STRUCTURE

### Directory Layout
```
src/
├── api/
│   └── cron.ts                    # Vercel Cron endpoint (main orchestrator)
├── config/
│   └── constants.ts               # Centralized configuration and constants
├── contracts/
│   └── internal-api.ts            # TypeScript interfaces for internal services
├── models/
│   ├── NewsArticle.ts             # Raw news article model
│   └── DeliverySummary.ts         # Daily summary with delivery tracking
├── services/
│   ├── newsAggregator.ts          # Fetches news from NewsAPI
│   ├── summarizer.ts              # Calls Gemini API for summarization
│   └── kakaoTalkClient.ts         # Sends messages via KakaoTalk API
└── utils/
    ├── envConfig.ts               # Environment variable loading/validation
    ├── logger.ts                  # Structured logging with credential masking
    ├── retryLogic.ts              # Exponential backoff retry & circuit breaker
    ├── errorHandler.ts            # Error classification
    └── credentialMasking.ts        # Security utility for hiding sensitive data

tests/
├── integration/
│   ├── dailyNewsFlow.test.ts      # Complete workflow tests
│   └── errorHandling.test.ts      # Error handling scenarios
├── security/
│   └── credentialSecurity.test.ts # Credential masking tests
└── fixtures/
    └── mockNews.json              # Mock news data for testing

Configuration Files:
├── package.json                   # Dependencies and scripts
├── tsconfig.json                  # TypeScript configuration
├── .env.example                   # Environment variable template
├── .env                          # Actual environment variables (not in git)
├── vitest.config.ts              # Testing framework config
├── .eslintrc.json                # Linting rules
├── .prettierrc.json              # Code formatting
└── vercel.json                   # Vercel deployment config
```

**Total Source Code:** ~2,450 lines of TypeScript

---

## 2. CURRENT NEWS AGGREGATION IMPLEMENTATION

### Data Models

#### NewsArticle (src/models/NewsArticle.ts)
```typescript
interface NewsArticle {
  id: string;              // MD5 hash of URL (unique)
  title: string;           // Article headline
  source: string;          // News organization name
  url: string;             // Direct link to article
  publishedAt: string;     // ISO 8601 datetime
  content: string;         // Full text or summary from source
  language: 'ko' | 'en';   // Original article language
  category?: string;       // Category like 'stocks', 'forex', 'business'
}
```

#### DeliverySummary (src/models/DeliverySummary.ts)
```typescript
interface DeliverySummary {
  id: string;              // UUID
  date: string;            // YYYY-MM-DD (KST)
  articles: SummaryArticle[]; // 1-5 summarized articles
  createdAt: string;       // ISO 8601 datetime
  messagePreview: string;  // Plain text preview
  status: 'ready' | 'delivered' | 'failed';
  deliveryAttempts: number; // 0-3
  lastError?: string;      // Error message if failed
}
```

#### SummaryArticle
```typescript
interface SummaryArticle {
  originalArticle: NewsArticle;
  summary: string;         // Korean summary (50-150 characters)
  summaryLanguage: 'ko';   // Always Korean
  summarizedAt: string;    // ISO 8601 datetime
}
```

### Current API Integration: NewsAPI.org

**Service:** `NewsAggregator` (src/services/newsAggregator.ts)

**Architecture:**
1. Fetches Korean economic news
2. Fetches international economic news
3. Validates and processes articles
4. Deduplicates based on URL hash
5. Filters articles older than 24 hours

**Korean News Fetch:**
- Query: `"경제 AND (주식 OR 환율 OR 통화 OR 기업)"`
- Language: `'ko'`
- Sort: `'publishedAt'` (newest first)
- Page Size: 5 articles

**International News Fetch:**
- Query: `"business OR economy OR stocks OR currency OR commodities"`
- Language: `'en'`
- Sort: `'publishedAt'`
- Page Size: 5 articles

**NewsAPI Endpoint:**
- Base URL: `https://newsapi.org/v2/everything`
- Auth: API key in query parameter
- Response: JSON with `status`, `totalResults`, `articles[]`

**Article Processing:**
- Validates required fields (title, url, content)
- Validates URL format (simple regex)
- Validates article age (max 24 hours)
- Maps to internal NewsArticle model
- Categorizes based on keywords

**Categorization Logic:**
```typescript
'주식' or 'stock'      → 'stocks'
'환율' or 'currency'   → 'forex'
'원유'/'유가'          → 'commodities'
'기업' or 'business'   → 'business' (default)
```

---

## 3. API ENDPOINT DEFINITIONS

### Configuration (src/config/constants.ts)

**News Configuration:**
```typescript
NEWS_CONFIG = {
  ARTICLES_PER_SUMMARY: 5,      // Target articles per summary
  MIN_ARTICLES: 1,              // Minimum for valid summary
  SOURCES: {
    KOREAN: ['newsapi'],
    INTERNATIONAL: ['newsapi']
  },
  CATEGORIES: ['business', 'economic', 'finance', 'stocks', 'market'],
  MAX_ARTICLE_AGE_HOURS: 24,
}
```

**NewsAPI Configuration (implicit):**
- Endpoint: `/v2/everything`
- Method: `GET`
- Required Parameters:
  - `q`: Search query (string)
  - `language`: Article language code
  - `sortBy`: 'publishedAt'
  - `pageSize`: Number of articles
  - `apiKey`: API authentication key

**Response Format Expected:**
```typescript
interface NewsAPIResponse {
  status: string;                    // 'ok' or 'error'
  totalResults: number;
  articles: Array<{
    source: { id?: string; name: string };
    author?: string;
    title: string;
    description?: string;
    url: string;
    urlToImage?: string;
    publishedAt: string;
    content?: string;
  }>;
}
```

### Other Service Endpoints

**Gemini API (Summarization):**
- Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent`
- Method: `POST`
- Auth: API key in query parameter
- Model: `gemini-1.5-flash`

**KakaoTalk API (Delivery):**
- Endpoint: `https://kapi.kakao.com/v2/api/talk/memo/default/send`
- Method: `POST`
- Auth: Bearer token in Authorization header
- Payload: `{ user_id, message, template_id }`

---

## 4. EXECUTION FLOW

### Daily Cron Job (src/api/cron.ts)

**Schedule:** 8 AM KST = 23:00 UTC (previous day)
- Cron Expression: `0 23 * * *`
- Deployment: Vercel serverless function

**Step-by-Step Execution:**

1. **Authentication**
   - Validates cron secret via Authorization header
   - Returns 401 if unauthorized

2. **Service Initialization**
   - Loads environment config
   - Instantiates NewsAggregator
   - Instantiates Summarizer
   - Instantiates KakaoTalkClient

3. **Step 1: News Aggregation**
   - Calls `newsAggregator.aggregateNews()`
   - Returns `{ korean: [], international: [] }`
   - Uses retry logic with exponential backoff
   - Logs Korean and international article counts
   - Continues if partial failure (graceful degradation)

4. **Step 2: Summarization**
   - Combines Korean and international articles
   - Calls `summarizer.summarizeMultiple(articles)`
   - Each article gets Gemini API summary
   - Validates summary length (50-150 characters)
   - Returns `SummaryArticle[]`
   - Fails entire cron if no articles summarized

5. **Step 3: Delivery Summary Creation**
   - Gets today's date in Korea timezone (YYYY-MM-DD)
   - Creates `DeliverySummary` instance
   - Validates summary (1-5 articles, valid summaries)
   - Calculates message size (must fit 2000 char KakaoTalk limit)
   - Generates message preview

6. **Step 4: Message Delivery**
   - Calls `kakaoTalkClient.sendDailySummary(summary)`
   - Formats message with emojis and structured layout
   - Sends via KakaoTalk API
   - Marks as `delivered` if success, `failed` if error
   - Returns response with request ID and attempt count

7. **Response**
   - Success: HTTP 200 with summary ID, article count, request ID
   - Partial failure: HTTP 200 (cron succeeds) with status details
   - Critical error: HTTP 500 with error message

**Error Handling:**
- Network errors: Retried with exponential backoff (1s, 2s, 4s)
- API errors: Classified as retryable or permanent
- Partial failures: Gracefully continues with available data
- All errors: Logged with structured context and masked credentials

---

## 5. CONFIGURATION & ENVIRONMENT VARIABLES

### Required Variables (.env)
```
KAKAO_TALK_API_KEY=your_api_key          # KakaoTalk REST API Key
GEMINI_API_KEY=your_gemini_key           # Google Gemini API Key
```

### Optional Variables
```
NEWS_API_KEY=your_newsapi_key            # NewsAPI.org key
SUPABASE_ENABLED=false                   # Enable Supabase logging
SUPABASE_URL=your_supabase_url           # Supabase URL (if enabled)
SUPABASE_KEY=your_supabase_key           # Supabase API key (if enabled)
LOG_LEVEL=debug                          # debug|info|warn|error
CRON_SECRET=your_secret                  # Secret for cron authentication
KAKAO_TALK_USER_ID=user_id               # User ID for KakaoTalk message
VERCEL_ENV=production                    # development|production|preview
```

### Config Validation
- `envConfig.ts`: Loads and validates all environment variables
- Fails fast if required keys missing
- Provides helpful error messages
- Supports lazy loading with singleton pattern

### Constants Structure (constants.ts)

**News Config:**
- Articles per summary: 5
- Max article age: 24 hours
- Categories: business, economic, finance, stocks, market

**Summary Config:**
- Summary length: 50-150 characters (Korean)
- Gemini model: gemini-1.5-flash
- Temperature: 0.7, TopP: 0.95, MaxTokens: 200
- Timeout: 30 seconds

**KakaoTalk Config:**
- Base URL: https://kapi.kakao.com
- Endpoint: /v2/api/talk/memo/default/send
- Max message length: 2000 characters
- API timeout: 10 seconds
- Rate limit: 1000 per day

**Retry Config:**
- Max attempts: 3
- Initial delay: 1 second
- Backoff multiplier: 2x exponential
- Max delay: 8 seconds

**Circuit Breaker Config:**
- Failure threshold: 5 consecutive failures
- Reset timeout: 5 minutes

**Timing Config:**
- Execution hour (KST): 8 AM
- Overall timeout: 5 minutes

---

## 6. TESTING INFRASTRUCTURE

### Test Framework: Vitest

**Test Files:**
- `tests/integration/dailyNewsFlow.test.ts` - Main workflow tests
- `tests/integration/errorHandling.test.ts` - Error scenarios
- `tests/security/credentialSecurity.test.ts` - Credential masking

**Mock Data:**
- `tests/fixtures/mockNews.json` - 5 Korean news articles with all required fields

**Test Coverage:**
- Model validation and methods
- Delivery summary lifecycle
- Service initialization
- Mock data structure validation
- Error handling scenarios

**Run Commands:**
```bash
npm test                    # Run all tests
npm run test:ui            # UI test runner
npm run test:coverage      # Coverage report
npm run lint               # ESLint check
npm run format             # Prettier formatting
```

---

## 7. KEY UTILITIES & FEATURES

### Logger (src/utils/logger.ts)
- Structured logging with JSON context
- Log levels: debug, info, warn, error
- Automatic credential masking (API keys hidden in logs)
- Timezone: ISO 8601 timestamps
- Context auditing for accidental credential exposure

### Retry Logic (src/utils/retryLogic.ts)
- Exponential backoff: 1s → 2s → 4s
- Retryable errors: timeouts, connection errors, 429, 5xx status codes
- Non-retryable: 4xx errors, invalid data
- Circuit breaker: Opens after 5 failures, resets after 5 minutes
- Detailed logging of each attempt

### Error Handling (src/utils/errorHandler.ts)
- Error classification: Network, API, Data, Config, Business Logic
- HTTP status mapping: 401→invalid key, 429→rate limit, 5xx→service unavailable
- ServiceError interface with code, message, retryable flag
- Context tracking for debugging

### Credential Security (src/utils/credentialMasking.ts)
- Masks API keys (shows last 4 characters)
- Masks tokens and passwords
- Masks object values containing sensitive keys
- Audit mode for detecting accidental exposure
- Safe error messages without sensitive data

---

## 8. DATA FLOW DIAGRAM

```
┌─────────────────────────────────────────────────────────────┐
│                    Vercel Cron (8 AM KST)                   │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
        ┌──────────────────────────────┐
        │   NewsAggregator.aggregate   │
        │   - Fetch Korean news        │
        │   - Fetch Int'l news         │
        │   - Validate & Process       │
        └──────────────┬───────────────┘
                       │
                       ▼ NewsArticle[]
        ┌──────────────────────────────┐
        │ Summarizer.summarizeMultiple │
        │ - Call Gemini API per article│
        │ - Validate summary length    │
        │ - Create SummaryArticle[]    │
        └──────────────┬───────────────┘
                       │
                       ▼ SummaryArticle[]
        ┌──────────────────────────────┐
        │  DeliverySummary.create      │
        │  - Group articles            │
        │  - Set date/status           │
        │  - Validate structure        │
        └──────────────┬───────────────┘
                       │
                       ▼ DeliverySummary
        ┌──────────────────────────────┐
        │ KakaoTalkClient.sendMessage  │
        │ - Format message with emojis │
        │ - Call KakaoTalk API         │
        │ - Track delivery status      │
        └──────────────┬───────────────┘
                       │
                       ▼
        HTTP 200 JSON Response
        {
          success: boolean,
          summaryId: string,
          articleCount: number,
          requestId: string,
          duration: number
        }
```

---

## 9. KEY CHARACTERISTICS FOR NAVER MIGRATION

### Current NewsAPI.org Implementation:
- **Query System:** Free-form keyword search
- **Language Filtering:** Explicit language parameter
- **Source Selection:** Implicit across all available sources
- **Content Fields:** title, description, content, url, publishedAt
- **Rate Limits:** Depends on plan (2000/month for free)
- **Authentication:** API key in query parameter

### Design Patterns to Maintain:
1. **Service Abstraction:** News fetching is isolated in `NewsAggregator`
2. **Retry Logic:** All API calls use exponential backoff
3. **Error Classification:** Network vs permanent errors handled differently
4. **Graceful Degradation:** Missing articles don't break entire flow
5. **Article Model:** Consistent NewsArticle interface across sources
6. **Validation:** Age, content, URL format checked before use
7. **Categorization:** Keywords mapped to category tags
8. **Logging:** All operations logged with masked credentials

### Points to Consider for Naver Integration:
1. **API Authentication:** May require different auth method
2. **Query Syntax:** Naver API may use different search syntax
3. **Language Support:** Check if language filtering is needed
4. **Source Organization:** How to filter for Korean news sources
5. **Response Format:** May need different field mapping
6. **Rate Limits:** Different limits may require caching strategy
7. **Filtering:** May need to add additional source/category filtering
8. **Backup Strategy:** How to handle Naver API unavailability

---

## 10. SUMMARY OF CRITICAL COMPONENTS

| Component | Purpose | File | Key Class |
|-----------|---------|------|-----------|
| News Fetching | Aggregates articles | newsAggregator.ts | NewsAggregator |
| Summarization | Creates Korean summaries | summarizer.ts | Summarizer |
| Delivery | Sends KakaoTalk messages | kakaoTalkClient.ts | KakaoTalkClient |
| Orchestration | Main workflow | cron.ts | N/A (handler function) |
| Data Models | Type definitions | NewsArticle.ts, DeliverySummary.ts | Classes |
| Error Handling | Retry & classification | retryLogic.ts, errorHandler.ts | Functions/Classes |
| Logging | Structured output | logger.ts | Logger class |
| Config | Constants & env vars | constants.ts, envConfig.ts | Functions |
| Contracts | Type definitions | internal-api.ts | Interfaces |

---

## 11. PROJECT METADATA

- **Language:** TypeScript
- **Node.js Version:** 18+
- **Framework:** Vercel Node (Serverless)
- **Package Manager:** npm
- **Testing:** Vitest
- **Linting:** ESLint
- **Formatting:** Prettier
- **Environment:** Development/Production

**Dependencies:**
- @vercel/node (serverless runtime)
- axios (HTTP client - in package but using fetch)
- dotenv (environment variables)
- uuid (ID generation)
- TypeScript (compilation)
- Vitest (testing)

---

