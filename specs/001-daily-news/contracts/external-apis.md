# External API Contracts

## 1. KakaoTalk Business Message API

**Purpose**: Send daily economic news summary to user via KakaoTalk

**Base URL**: `https://kapi.kakao.com`

### Send Message Endpoint

```
POST /v2/api/talk/memo/default/send
Content-Type: application/x-www-form-urlencoded
Authorization: Bearer {KAKAO_TALK_API_KEY}
```

**Request Body**:
```
text: "🌍 오늘의 경제뉴스 (2025-11-06)\n\n1. [조선비즈] 한국 수출 15% 증가... https://chosun.com/article/123\n2. [한국경제] 달러 강세 지속... https://hankyung.com/article/456"
```

**Response Success (200)**:
```json
{
  "result_code": 0,
  "msg": "ok",
  "request_id": "a12cd34-1234-5678-1234-567890123456"
}
```

**Response Errors**:
- `401`: Invalid or expired API key
- `429`: Rate limit exceeded (typically 1000 messages/day)
- `500`: Server error

**Constraints**:
- Message text limit: 2000 characters
- Rate limit: Typically 1000 messages/day for business accounts
- Delivery latency: Usually <1 second
- Retry strategy: Exponential backoff up to 3 attempts

---

## 2. Gemini API (Text Generation)

**Purpose**: Generate Korean-language summaries of economic news articles

**Base URL**: `https://generativelanguage.googleapis.com/v1beta/models`

### Generate Content Endpoint

```
POST /gemini-1.5-flash:generateContent?key={GEMINI_API_KEY}
Content-Type: application/json
```

**Request Body**:
```json
{
  "contents": [
    {
      "parts": [
        {
          "text": "Summarize this economic news in Korean (50-150 characters max, no line breaks): [ARTICLE_CONTENT]"
        }
      ]
    }
  ],
  "generationConfig": {
    "temperature": 0.7,
    "topP": 0.95,
    "topK": 40,
    "maxOutputTokens": 200
  }
}
```

**Response Success (200)**:
```json
{
  "candidates": [
    {
      "content": {
        "parts": [
          {
            "text": "한국 수출이 15% 증가하며 반도체 부문이 주도적 역할을 하고 있습니다."
          }
        ]
      },
      "finishReason": "STOP",
      "safetyRatings": [...]
    }
  ]
}
```

**Response Errors**:
- `400`: Invalid request format
- `401`: Invalid API key
- `429`: Rate limit exceeded
- `500`: Server error

**Constraints**:
- Free tier: 15 requests per minute
- Paid tier: Higher limits available
- Response latency: 1-5 seconds typical
- Token limit: ~1 million tokens/month (free tier)

**Batch Processing**:
- Process up to 5 articles in sequence (not parallel)
- Each article calls the API once
- Total execution time: ~5-10 seconds for 5 articles

---

## 3. NewsAPI.org (International News)

**Purpose**: Fetch international economic news (optional, for international coverage)

**Base URL**: `https://newsapi.org/v2`

### Top Headlines Endpoint

```
GET /top-headlines?category=business&country=us&sortBy=publishedAt&apiKey={NEWS_API_KEY}
```

**Query Parameters**:
- `category`: "business" for economic news
- `country`: "us", "kr", "gb", etc.
- `sortBy`: "publishedAt" for latest first
- `pageSize`: 10-100

**Response Success (200)**:
```json
{
  "status": "ok",
  "totalResults": 3847,
  "articles": [
    {
      "source": {
        "id": "cnn",
        "name": "CNN"
      },
      "author": "John Doe",
      "title": "US Stock Market Reaches New High",
      "description": "The S&P 500 index...",
      "url": "https://cnn.com/article/123",
      "urlToImage": "https://...",
      "publishedAt": "2025-11-06T18:30:00Z",
      "content": "Full article content..."
    }
  ]
}
```

**Response Errors**:
- `401`: Invalid API key
- `426`: Upgrade required (exceeded free tier limits)
- `429`: Rate limit exceeded
- `500`: Server error

**Constraints**:
- Free tier: 100 requests/day
- Rate limit: 1 request per 12 hours in free tier
- Article history: Up to 30 days
- Fresh articles every: 15 minutes

---

## 4. Korean Financial News Sources (Direct Integration)

**Purpose**: Fetch Korean-specific economic news for local coverage

### Option A: Naver News API (if available)
```
GET https://news.naver.com/ranking/popular.naver?sid1=101
```

### Option B: Daum News RSS Feed
```
GET https://feeds.daum.net/rss/news/business.xml
```

### Option C: Direct Web Scraping (Last Resort)
Target sites:
- 조선비즈: https://biz.chosun.com/
- 한국경제: https://www.hankyung.com/
- 매일경제: https://mk.co.kr/

**Note**: Web scraping requires careful handling of Terms of Service and robots.txt compliance.

---

## 5. Vercel Cron API (Scheduled Execution)

**Purpose**: Trigger daily execution at 8 AM KST

**Configuration File**: `vercel.json`

```json
{
  "crons": [
    {
      "path": "/api/cron",
      "schedule": "0 23 * * *"
    }
  ]
}
```

**Cron Expression**: `0 23 * * *`
- Executes 23:00 UTC (11 PM UTC) every day
- Which equals 08:00 KST (8 AM Korea Standard Time)

**Execution Context**:
- Timeout: 900 seconds (15 minutes) for Vercel Pro, 60 seconds for Hobby
- Memory: Serverless function limits
- Environment variables: Automatically available
- Response: Should return HTTP 200 for successful execution

---

## Error Handling Across APIs

**Transient Errors (Retryable)**:
- Network timeouts
- HTTP 429 (rate limit)
- HTTP 500-502 (server errors)
- Gemini API rate limits

**Permanent Errors (Not Retryable)**:
- HTTP 401 (authentication failure)
- HTTP 400 (bad request)
- Invalid API keys
- Malformed requests

**Strategy**:
- Retryable: Implement exponential backoff (1s, 2s, 4s)
- Non-retryable: Log error and continue with remaining articles
- Circuit breaker: After 5 consecutive failures, halt execution for 5 minutes

---

## Rate Limiting & Quotas Summary

| API | Limit | Impact |
|-----|-------|--------|
| KakaoTalk | 1000 msg/day | No issue for 1 daily message |
| Gemini | 15 req/min (free) | 5 articles/execution = OK |
| NewsAPI | 100 req/day (free) | 2-3 calls per day = OK |
| Korean Sources | Varies | Implement respectful scraping |
| Vercel Cron | Unlimited | No constraints |

