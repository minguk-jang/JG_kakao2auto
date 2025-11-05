# Phase 1 Design: Data Model

**Status**: Complete
**Date**: 2025-11-06

## Entity Definitions

### 1. NewsArticle

Represents a single economic news article fetched from news sources.

**Fields**:
- `id` (string): Unique identifier from source (URL hash or source-provided ID)
- `title` (string): Article headline in original language
- `source` (string): News organization name (e.g., "Reuters", "조선비즈")
- `url` (string): Direct link to original article
- `publishedAt` (ISO 8601 datetime): Publication timestamp
- `content` (string): Full article text or summary from source (optional)
- `language` (enum): "ko" for Korean, "en" for English
- `category` (string): Economic news category (stocks, bonds, foreign exchange, commodities, etc.)

**Validation Rules**:
- `title`: Required, non-empty, max 500 characters
- `source`: Required, non-empty, max 100 characters
- `url`: Required, valid HTTP(S) URL, must be unique per day
- `publishedAt`: Required, must be within last 24 hours
- `language`: Required, one of ["ko", "en"]
- `category`: Optional, max 50 characters

**State Transitions**:
- Initial state: "fetched" - newly retrieved from news source
- After summarization: "summarized" - ready for delivery
- After delivery: "delivered" - included in daily summary message

---

### 2. SummaryArticle

Represents a news article with its Korean summary, ready for delivery.

**Fields**:
- `originalArticle` (NewsArticle): Reference to the source article
- `summary` (string): Korean-language summary (50-150 characters)
- `summaryLanguage` (string): Always "ko" for Korean
- `summarizedAt` (ISO 8601 datetime): Timestamp when summary was generated

**Validation Rules**:
- `summary`: Required, 50-150 Korean characters (not bytes)
- `summaryLanguage`: Required, always "ko"
- `summarizedAt`: Required, must be recent (within same execution)

**Relationship**:
- One-to-one mapping with NewsArticle
- Cannot exist without a valid NewsArticle

---

### 3. DailySummary

Represents the complete daily economic news summary ready to send to user.

**Fields**:
- `id` (string): UUID, unique per execution day
- `date` (ISO 8601 date): YYYY-MM-DD format (KST date)
- `articles` (array[SummaryArticle]): Up to 5 summarized news articles
- `createdAt` (ISO 8601 datetime): Timestamp when summary was compiled
- `messagePreview` (string): Plain text preview of the message to be sent
- `status` (enum): "ready" | "delivered" | "failed"
- `deliveryAttempts` (number): Count of delivery attempts
- `lastError` (string): Error message from last failed delivery attempt (nullable)

**Validation Rules**:
- `articles`: Required, array length between 1-5 articles
- `articles[*].summary`: Must be unique per day (no duplicate summaries)
- `status`: Required, one of ["ready", "delivered", "failed"]
- `deliveryAttempts`: Non-negative integer, max 3
- `date`: Required, must match KST timezone (not UTC)

**State Transitions**:
1. "ready" → "delivered" (successful KakaoTalk send)
2. "ready" → "failed" (3 delivery attempts exhausted)
3. "failed" → "ready" (manual retry, optional future feature)

**Message Format Example**:
```
🌍 오늘의 경제뉴스 (2025-11-06)

1. [조선비즈] 한국 수출 15% 증가, 반도체 주도... https://chosun.com/article/123
2. [한국경제] 달러 강세 지속, 원화 환율 1,300 돌파... https://hankyung.com/article/456
3. [Reuters] Fed 금리 인상 준비, 글로벌 시장 영향... https://reuters.com/article/789
4. [Bloomberg] 테슬라 주가 급등, AI 호재 작용... https://bloomberg.com/article/012
5. [매일경제] 코인 시장 활성화, 비트코인 $40,000 돌파... https://mk.co.kr/article/345
```

---

### 4. DeliveryLog (Optional - Supabase)

Represents historical record of a delivery event (only if Supabase enabled).

**Fields**:
- `id` (string): UUID
- `dailySummaryId` (string): Reference to DailySummary
- `date` (ISO 8601 date): KST date
- `status` (enum): "success" | "failed" | "retried"
- `attemptNumber` (number): Which attempt (1, 2, or 3)
- `errorMessage` (string): Error details if failed (nullable)
- `responseStatus` (number): HTTP status code from KakaoTalk API (nullable)
- `createdAt` (ISO 8601 datetime): Timestamp of this log entry
- `duration` (number): Execution time in milliseconds

**Validation Rules**:
- `dailySummaryId`: Required, must reference existing DailySummary
- `status`: Required, one of ["success", "failed", "retried"]
- `attemptNumber`: Required, one of [1, 2, 3]
- `duration`: Non-negative integer in milliseconds

**Purpose**:
- Track delivery success rate
- Debug failed deliveries
- Monitor performance metrics
- Future: Build delivery analytics dashboard

---

## Entity Relationships

```
NewsArticle (many)
    ↓
SummaryArticle (1:1 mapping)
    ↓
DailySummary (contains 1-5 SummaryArticles)
    ↓
DeliveryLog (optional, tracks delivery events)
```

**Data Flow**:
1. **Fetch Phase**: NewsArticles fetched from multiple sources
2. **Filter Phase**: Top 5 news articles selected by relevance
3. **Summarize Phase**: Each NewsArticle → SummaryArticle (Gemini API)
4. **Compile Phase**: SummaryArticles → DailySummary (ready to send)
5. **Deliver Phase**: DailySummary sent via KakaoTalk API
6. **Log Phase** (optional): DeliveryLog entry created in Supabase

---

## Database Schema (Optional Supabase)

If using Supabase, the following tables would be created:

```sql
-- Delivery Logs (for tracking and analytics)
CREATE TABLE delivery_logs (
  id UUID PRIMARY KEY,
  date DATE NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('success', 'failed', 'retried')),
  attempt_number INTEGER NOT NULL CHECK (attempt_number IN (1, 2, 3)),
  error_message TEXT,
  response_status INTEGER,
  created_at TIMESTAMP NOT NULL,
  duration INTEGER NOT NULL,
  INDEX idx_date (date),
  INDEX idx_status (status)
);

-- Future: User Preferences (for multi-user support)
-- CREATE TABLE user_preferences (
--   id UUID PRIMARY KEY,
--   kakao_user_id VARCHAR(255) UNIQUE NOT NULL,
--   categories VARCHAR(255)[] DEFAULT '{}',
--   language VARCHAR(5) DEFAULT 'ko',
--   active BOOLEAN DEFAULT TRUE,
--   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
-- );
```

---

## Validation & Error Handling

**Article Validation Failures**:
- Invalid URL format → Log and skip article
- Missing title or source → Log and skip article
- Old publish date (>24 hours) → Log and skip article
- Duplicate URL in daily set → Keep first, skip duplicate

**Summary Generation Failures**:
- Gemini API timeout → Skip this article, continue with others
- Gemini API rate limit → Implement backoff and retry remaining articles
- Invalid response format → Log error and skip article

**Delivery Failures**:
- KakaoTalk API unavailable → Retry up to 3 times with exponential backoff
- Invalid credentials → Log error, alert operator (via logs)
- Empty article list → Create summary with message "No significant economic news today"

---

## Constraints & Assumptions

- **Timezone**: All dates use KST (Korea Standard Time, UTC+9)
- **Article Uniqueness**: Determined by URL (same URL on different days is new article)
- **Summary Language**: Always Korean, even if source article is English
- **Summary Length**: Always 50-150 Korean characters (not byte-based)
- **Message Format**: Plain text with links, no rich formatting (KakaoTalk limitation)
- **Storage**: MVP runs without database; Supabase optional for logging
