# Current API Integration Structure

## News Source: NewsAPI.org

### Fetch Korean News
```
GET https://newsapi.org/v2/everything
├── q: "경제 AND (주식 OR 환율 OR 통화 OR 기업)"
├── language: "ko"
├── sortBy: "publishedAt"
├── pageSize: 5
└── apiKey: ${NEWS_API_KEY}

Response:
{
  status: "ok",
  totalResults: 12345,
  articles: [
    {
      source: { id: null, name: "조선비즈" },
      author: "Author Name",
      title: "한국 수출 지난달 15% 증가...",
      description: "Description text...",
      url: "https://example.com/...",
      urlToImage: "https://...",
      publishedAt: "2025-11-06T12:00:00Z",
      content: "Full content text..."
    },
    // ... more articles
  ]
}

Processing:
1. Validates each article (title, url, content required)
2. Checks article age (max 24 hours)
3. Validates URL format (regex: /^https?:\/\/.+/)
4. Maps to NewsArticle model
5. Generates ID (MD5 hash of URL)
6. Categorizes (stocks, forex, commodities, business)
```

### Fetch International News
```
GET https://newsapi.org/v2/everything
├── q: "business OR economy OR stocks OR currency OR commodities"
├── language: "en"
├── sortBy: "publishedAt"
├── pageSize: 5
└── apiKey: ${NEWS_API_KEY}

Response: Same format as Korean news
```

---

## Summarization Service: Google Gemini API

### Call Gemini API
```
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}

Request Body:
{
  contents: [
    {
      parts: [
        {
          text: `다음 뉴스 기사를 정확하고 명확하게 요약해주세요.

제목: ${article.title}
원문 언어: ${article.language === 'ko' ? '한국어' : '영어'}
원문 내용: ${article.content}

요구사항:
1. 한국어로 요약하세요
2. 50자 이상 150자 이하로 작성하세요
3. 가장 중요한 정보만 포함하세요
4. 명확하고 이해하기 쉽게 작성하세요

요약:`
        }
      ]
    }
  ],
  generationConfig: {
    temperature: 0.7,
    maxOutputTokens: 200
  }
}

Response:
{
  candidates: [
    {
      content: {
        parts: [
          {
            text: "한국 수출이 전월 대비 15% 증가하며 경기 회복세를 보였다. 특히 반도체와 자동차 부품, 디스플레이 분야에서 선전했으며, 글로벌 반도체 수요 회복이 주요 원인으로 분석된다."
          }
        ]
      },
      finishReason: "STOP"
    }
  ]
}

Processing:
1. Extracts text from candidates[0].content.parts[0].text
2. Validates summary length (50-150 characters)
3. Creates SummaryArticle with original article + summary
```

---

## Delivery Service: KakaoTalk Business API

### Send Message
```
POST https://kapi.kakao.com/v2/api/talk/memo/default/send

Headers:
├── Content-Type: application/json
└── Authorization: Bearer ${KAKAO_TALK_API_KEY}

Request Body:
{
  user_id: "${KAKAO_TALK_USER_ID}",
  message: "🌍 일일 경제뉴스 요약\n📅 2025-11-06\n\n1. 📈 한국 수출 지난달 15% 증가, 반도체 주도\n한국 수출이 전월 대비 15% 증가하며 경기 회복세를 보였다...\n🔗 조선비즈\n\n... (2-5 articles)\n\n✨ 이 뉴스는 AI가 요약한 내용입니다.",
  template_id: null
}

Response:
{
  result_code: 0,
  msg: "Success",
  request_id: "abc123def456"
}

Processing:
1. Formats message with emojis and structure
2. Validates message length (max 2000 characters)
3. Sends to KakaoTalk API
4. Returns result_code, msg, request_id
5. Tracks delivery status (delivered/failed)
```

---

## Article Processing Pipeline

### Input (Raw NewsAPI Article)
```typescript
{
  source: { id: null, name: "조선비즈" },
  author: "Reporter Name",
  title: "한국 수출 지난달 15% 증가, 반도체 주도",
  description: "한국의 수출이...",
  url: "https://example.com/chosun/001",
  urlToImage: "https://...",
  publishedAt: "2025-11-06T12:00:00Z",
  content: "한국의 수출이 전월 대비 15% 증가하며..."
}
```

### Processing Steps
1. **Validation**
   - Check publishedAt is within 24 hours
   - Verify title, url, content are non-empty
   - Validate URL matches pattern `/^https?:\/\/.+/`

2. **ID Generation**
   - Create MD5 hash of URL
   - Use as unique article identifier

3. **Categorization**
   - Scan title + description for keywords
   - Map to categories: stocks, forex, commodities, business
   - Default to 'business' if no match

4. **Normalization**
   - Trim whitespace from fields
   - Use description or content if one is missing
   - Set language based on fetch operation (ko or en)

### Output (NewsArticle Model)
```typescript
{
  id: "a1b2c3d4e5f6g7h8i9j0k1l2",        // MD5 hash
  title: "한국 수출 지난달 15% 증가, 반도체 주도",
  source: "조선비즈",
  url: "https://example.com/chosun/001",
  publishedAt: "2025-11-06T12:00:00Z",
  content: "한국의 수출이 전월 대비 15% 증가하며...",
  language: "ko",
  category: "stocks"
}
```

---

## Retry & Error Handling

### Exponential Backoff Configuration
```
Attempt 1: Immediate
Attempt 2: Wait 1s, then retry
Attempt 3: Wait 2s, then retry
Attempt 4: Wait 4s, then retry (max 3 attempts total before failure)
```

### Retryable Errors
- Network timeouts (ETIMEDOUT, ECONNRESET, ECONNREFUSED)
- Rate limiting (HTTP 429)
- Server errors (HTTP 5xx)

### Non-Retryable Errors
- Invalid API key (HTTP 401, 403)
- Invalid request (HTTP 400)
- Data validation errors
- Business logic errors

### Circuit Breaker
- Opens after 5 consecutive failures
- Prevents cascading failures
- Resets after 5 minutes
- States: closed → open → half-open → closed

---

## Configuration Mapping

### For Naver News API Migration

Current NewsAPI Fields → Target NewsArticle Fields:
```
source.name                 → source
title                       → title
url                        → url
publishedAt                → publishedAt
content OR description     → content
(inferred from language)   → language
(categorized from content) → category
(MD5 hash of url)          → id
```

### Changes Needed for Naver API
1. **Authentication Method**
   - NewsAPI: Query parameter `?apiKey=...`
   - Naver: May use header or different method

2. **Query Syntax**
   - NewsAPI: Keyword boolean operators
   - Naver: May use different search syntax

3. **Response Format**
   - May have different field names
   - May have different nested structure
   - May have different pagination

4. **Language Filtering**
   - NewsAPI: Explicit `language` parameter
   - Naver: May be implicit or use different method

5. **Rate Limiting**
   - NewsAPI: Monthly quota with free tier
   - Naver: May have different limits

---

## Message Formatting Template

### KakaoTalk Message Structure
```
🌍 일일 경제뉴스 요약
📅 YYYY-MM-DD

[Article 1]
1. [EMOJI] Title
   Summary text here...
   🔗 Source

[Article 2]
2. [EMOJI] Title
   Summary text here...
   🔗 Source

[Article 3-5 if available]

✨ 이 뉴스는 AI가 요약한 내용입니다.
```

### Category Emojis
- 📈 stocks (주식)
- 💱 forex (환율)
- 🛢️ commodities (원유)
- 💼 business (기업, 경제)

### Message Constraints
- **Max Length:** 2000 characters
- **Min Articles:** 1
- **Max Articles:** 5
- **Summary Length:** 50-150 characters (Korean)

---

## Error Response Examples

### NewsAPI Error
```
{
  status: "error",
  code: "apiKeyInvalid"
}
→ Classified as: INVALID_API_KEY (non-retryable)
```

### Gemini API Error
```
{
  error: {
    code: 400,
    message: "Invalid request"
  }
}
→ HTTP 400 → Classified as: INVALID_REQUEST (non-retryable)
```

### KakaoTalk API Error
```
{
  result_code: 4009,
  msg: "User not found"
}
→ result_code !== 0 → Error (may be retryable based on code)
```

---

## Environment Variables for APIs

### Required
```
KAKAO_TALK_API_KEY         # KakaoTalk REST API Key
GEMINI_API_KEY             # Google Gemini API Key
```

### Optional
```
NEWS_API_KEY               # NewsAPI.org key (currently in use)
KAKAO_TALK_USER_ID         # User ID for KakaoTalk delivery
CRON_SECRET                # Secret for cron authentication
```

### For Naver API Integration
```
# Add these when Naver API is integrated
NAVER_CLIENT_ID            # Naver API Client ID
NAVER_CLIENT_SECRET        # Naver API Client Secret
NAVER_API_KEY              # Naver API Key (if separate)
USE_NAVER_API              # Feature flag to switch APIs
```

