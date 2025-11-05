# Key Code Snippets for Understanding Current Implementation

## 1. Main News Fetching Flow (NewsAggregator)

### Method: aggregateNews()
**File:** `src/services/newsAggregator.ts` (lines 26-51)

```typescript
async aggregateNews(): Promise<{
  korean: NewsArticleContract[];
  international: NewsArticleContract[];
}> {
  logger.info('Starting news aggregation', {
    maxArticles: NEWS_CONFIG.ARTICLES_PER_SUMMARY,
    categories: NEWS_CONFIG.CATEGORIES,
  });

  try {
    const [korean, international] = await Promise.all([
      this.fetchKoreanNews(),
      this.fetchInternationalNews(),
    ]);

    logger.info('News aggregation completed', {
      koreanArticles: korean.length,
      internationalArticles: international.length,
    });

    return { korean, international };
  } catch (error) {
    logger.error('News aggregation failed', error as Error);
    throw createServiceError(error, 'News aggregation');
  }
}
```

### Key Characteristics:
- Parallel fetching of Korean and international news
- Returns structured object with separate arrays
- Uses try-catch for error handling
- Logs article counts for monitoring

---

## 2. Korean News Query (newsAggregator.ts, lines 56-80)

```typescript
private async fetchKoreanNews(): Promise<NewsArticleContract[]> {
  logger.debug('Fetching Korean economic news');

  try {
    const query = '경제 AND (주식 OR 환율 OR 통화 OR 기업)';
    const result = await retryWithBackoff(
      () =>
        this.fetchFromNewsAPI({
          q: query,
          language: 'ko',
          sortBy: 'publishedAt',
          pageSize: NEWS_CONFIG.ARTICLES_PER_SUMMARY,
        }),
      {},
      'Korean news fetch'
    );

    return result.success && result.data
      ? this.validateAndProcessArticles(result.data, 'ko')
      : [];
  } catch (error) {
    logger.warn('Failed to fetch Korean news, continuing with empty list');
    return [];
  }
}
```

### Key Characteristics:
- Fixed Korean query with economic keywords
- Language explicitly set to 'ko'
- Uses retryWithBackoff for resilience
- Graceful degradation: returns empty array on failure

---

## 3. NewsAPI Call (newsAggregator.ts, lines 114-146)

```typescript
private async fetchFromNewsAPI(params: {
  q: string;
  language: string;
  sortBy: string;
  pageSize: number;
}): Promise<any[]> {
  const url = new URL(`${this.newsApiBaseUrl}/everything`);
  url.searchParams.append('q', params.q);
  url.searchParams.append('language', params.language);
  url.searchParams.append('sortBy', params.sortBy);
  url.searchParams.append('pageSize', params.pageSize.toString());
  url.searchParams.append('apiKey', this.newsApiKey);

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'User-Agent': 'DailyNewsBot/1.0',
    },
  });

  if (!response.ok) {
    const error = new Error(`NewsAPI returned ${response.status}`);
    throw createServiceError(error, 'NewsAPI call');
  }

  const data = (await response.json()) as NewsAPIResponse;

  if (data.status !== 'ok') {
    throw createServiceError(new Error(data.status), 'NewsAPI status');
  }

  return data.articles || [];
}
```

### Key Characteristics:
- Uses native fetch (not axios despite dependency)
- Dynamic URL building with URLSearchParams
- Validates response status (ok/error)
- Custom User-Agent header
- Returns articles array

---

## 4. Article Validation & Processing (newsAggregator.ts, lines 150-201)

```typescript
private validateAndProcessArticles(
  articles: any[],
  language: 'ko' | 'en'
): NewsArticleContract[] {
  const processed: NewsArticleContract[] = [];
  const now = new Date();
  const maxAge = NEWS_CONFIG.MAX_ARTICLE_AGE_HOURS * 60 * 60 * 1000;

  for (const article of articles.slice(0, NEWS_CONFIG.ARTICLES_PER_SUMMARY)) {
    try {
      // Check article age
      const publishedAt = new Date(article.publishedAt);
      if (now.getTime() - publishedAt.getTime() > maxAge) {
        logger.debug('Skipping old article');
        continue;
      }

      // Validate required fields
      if (!article.title || !article.url || !article.content) {
        logger.debug('Skipping article with missing fields');
        continue;
      }

      // Validate URL format
      if (!this.isValidUrl(article.url)) {
        logger.debug('Skipping article with invalid URL');
        continue;
      }

      // Create NewsArticle
      const newsArticle: NewsArticleContract = {
        id: this.generateArticleId(article.url),
        title: article.title.trim(),
        source: article.source?.name || 'Unknown',
        url: article.url.trim(),
        publishedAt: article.publishedAt,
        content: (article.content || article.description || '').trim(),
        language,
        category: this.categorizeArticle(article.title, article.description),
      };

      processed.push(newsArticle);
    } catch (error) {
      logger.warn('Error processing article', {
        errorMsg: (error as any)?.message || String(error),
      });
    }
  }

  return processed;
}
```

### Validation Rules:
- Max 24 hours old (MAX_ARTICLE_AGE_HOURS)
- Title, URL, content all required
- URL must match pattern `/^https?:\/\/.+/`
- Skips invalid articles, continues with rest

---

## 5. Article Categorization (newsAggregator.ts, lines 224-236)

```typescript
private categorizeArticle(title: string, description?: string): string {
  const content = `${title} ${description || ''}`.toLowerCase();

  if (content.includes('주식') || content.includes('stock')) return 'stocks';
  if (content.includes('환율') || content.includes('currency') || content.includes('forex'))
    return 'forex';
  if (content.includes('기업') || content.includes('company') || content.includes('business'))
    return 'business';
  if (content.includes('원유') || content.includes('유가') || content.includes('commodit'))
    return 'commodities';

  return 'business';  // Default category
}
```

### Category Keywords:
- **stocks (주식):** includes 주식, stock
- **forex (환율):** includes 환율, currency, forex
- **business (기업):** includes 기업, company, business
- **commodities (원유):** includes 원유, 유가, commodit
- **default:** business

---

## 6. Summarization Flow (Summarizer)

**File:** `src/services/summarizer.ts` (lines 30-68)

```typescript
async summarizeArticle(article: NewsArticleContract): Promise<SummaryArticle> {
  logger.debug('Summarizing article', { articleId: article.id });

  try {
    const result = await retryWithBackoff(
      () => this.callGeminiAPI(article),
      {},
      `Summarize article ${article.id}`
    );

    if (!result.success || !result.data) {
      throw result.error || new Error('Unknown error');
    }

    const summary = result.data;

    // Validate summary length
    if (!this.isValidSummary(summary)) {
      throw new Error(`Summary length invalid: ${summary.length}`);
    }

    const summaryArticle: SummaryArticle = {
      originalArticle: article,
      summary,
      summaryLanguage: 'ko',
      summarizedAt: new Date().toISOString(),
    };

    logger.debug('Article summarized successfully', {
      articleId: article.id,
      summaryLength: summary.length,
    });

    return summaryArticle;
  } catch (error) {
    logger.error('Failed to summarize article', error as Error);
    throw createServiceError(error, 'Summarize article');
  }
}
```

### Validation:
- Summary must be 50-150 characters (Korean)
- Validates after Gemini response
- Includes retry logic
- Wraps errors for consistent handling

---

## 7. Gemini Prompt Template (Summarizer, lines 165-181)

```typescript
private buildPrompt(article: NewsArticleContract): string {
  const language = article.language === 'ko' ? '한국어' : '영어';

  return `다음 뉴스 기사를 정확하고 명확하게 요약해주세요.

제목: ${article.title}
원문 언어: ${language}
원문 내용: ${article.content}

요구사항:
1. 한국어로 요약하세요
2. 50자 이상 150자 이하로 작성하세요
3. 가장 중요한 정보만 포함하세요
4. 명확하고 이해하기 쉽게 작성하세요

요약:`;
}
```

### Key Points:
- Always summarize to Korean (한국어)
- Length constraint: 50-150 characters
- Focus on essential information
- Clear and understandable
- Works for both Korean and English source articles

---

## 8. Message Formatting (KakaoTalkClient, lines 105-123)

```typescript
private formatMessage(summary: DailySummaryContract): string {
  const header = `${MESSAGE_TEMPLATE.HEADER_EMOJI} 일일 경제뉴스 요약\n`;
  const dateInfo = `📅 ${summary.date}\n\n`;

  const articlesText = summary.articles
    .map((article, index) => {
      const categoryEmoji = this.getCategoryEmoji(article.originalArticle.category);
      const title = article.originalArticle.title;
      const summaryText = article.summary;
      const source = article.originalArticle.source;

      return `${index + 1}. ${categoryEmoji} ${title}\n${summaryText}\n🔗 ${source}\n`;
    })
    .join('\n');

  const footer = `\n\n✨ 이 뉴스는 AI가 요약한 내용입니다.`;

  return header + dateInfo + articlesText + footer;
}
```

### Message Structure:
1. Header with emoji and title
2. Date information
3. Numbered articles with:
   - Category emoji
   - Title
   - Summary
   - Source with link emoji
4. Footer with AI attribution

---

## 9. Retry Logic with Exponential Backoff (retryLogic.ts, lines 73-143)

```typescript
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {},
  operationName: string = 'Operation'
): Promise<RetryResult<T>> {
  const finalConfig = { ...DEFAULT_RETRY_CONFIG, ...config };
  const startTime = Date.now();
  let lastError: Error | undefined;
  let currentDelay = finalConfig.initialDelayMs;

  for (let attempt = 1; attempt <= finalConfig.maxAttempts; attempt++) {
    try {
      logger.debug(`${operationName}: Attempt ${attempt}/${finalConfig.maxAttempts}`);
      const result = await fn();

      const totalTimeMs = Date.now() - startTime;
      logger.info(`${operationName}: Success on attempt ${attempt}`, {
        totalTimeMs,
      });

      return {
        success: true,
        data: result,
        attempts: attempt,
        totalTimeMs,
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      const isRetryable = isRetryableError(error);
      const isLastAttempt = attempt === finalConfig.maxAttempts;

      logger.warn(`${operationName}: Attempt ${attempt} failed`, {
        error: lastError.message,
        retryable: isRetryable,
        isLastAttempt,
      });

      // If not retryable or last attempt, fail immediately
      if (!isRetryable || isLastAttempt) {
        const totalTimeMs = Date.now() - startTime;
        return {
          success: false,
          error: lastError,
          attempts: attempt,
          totalTimeMs,
        };
      }

      // Wait before retrying with exponential backoff
      const delay = Math.min(currentDelay, finalConfig.maxDelayMs);
      logger.debug(`${operationName}: Retrying in ${delay}ms`, {
        attempt,
        delay,
      });

      await new Promise((resolve) => setTimeout(resolve, delay));
      currentDelay *= finalConfig.backoffMultiplier;
    }
  }

  // Should not reach here, but handle just in case
  const totalTimeMs = Date.now() - startTime;
  return {
    success: false,
    error: lastError || new Error('Unknown error'),
    attempts: finalConfig.maxAttempts,
    totalTimeMs,
  };
}
```

### Backoff Calculation:
- Attempt 1: Immediate
- Attempt 2: After 1s (1000ms * multiplier^0)
- Attempt 3: After 2s (1000ms * multiplier^1)
- Attempt 4: After 4s (1000ms * multiplier^2, capped at maxDelayMs)
- Default multiplier: 2x exponential

---

## 10. Credential Masking in Logger (logger.ts, lines 42-60)

```typescript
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
```

### Security Features:
- Automatic masking of sensitive fields
- Audit mode detects exposure in development
- Shows warnings for exposed credentials
- Different behavior for production vs development

---

## 11. Cron Job Execution (cron.ts, lines 17-220)

Key sections:

**Step 1: Aggregation (lines 51-74)**
```typescript
let korean: any[] = [];
let international: any[] = [];

try {
  const aggregated = await newsAggregator.aggregateNews();
  korean = aggregated.korean;
  international = aggregated.international;
} catch (error) {
  logger.warn('News aggregation step failed, continuing with partial recovery', {
    executionId,
    errorMsg: (error as Error).message,
  });
}

const allArticles = [...korean, ...international];
```

**Step 2: Summarization (lines 88-107)**
```typescript
let summaryArticles: any[] = [];
try {
  summaryArticles = await summarizer.summarizeMultiple(allArticles);
} catch (error) {
  logger.warn('Summarization step failed', {
    executionId,
    errorMsg: (error as Error).message,
  });
  summarizationErrors++;
}
```

**Step 3: Delivery Summary (lines 122-147)**
```typescript
const today = getKoreaDate();
const deliverySummary = new DeliverySummary({
  date: today,
  articles: summaryArticles,
});

// Validate summary
if (!deliverySummary.isValid()) {
  logger.error('Delivery summary validation failed', {
    executionId,
    summaryId: deliverySummary.id,
  });
  throw new Error('Delivery summary validation failed');
}
```

**Step 4: Send Message (lines 150-202)**
```typescript
const sendResult = await kakaoTalkClient.sendDailySummary(deliverySummary);

if (sendResult.success) {
  deliverySummary.markDelivered();
  logger.info('Cron job completed successfully', {
    executionId,
    summaryId: deliverySummary.id,
    requestId: sendResult.requestId,
    attempt: sendResult.attempt,
    duration: Date.now() - startTime,
  });
  // Return success response
} else {
  deliverySummary.markFailed(sendResult.error?.message || 'Unknown delivery error');
  // Return failure response
}
```

---

## 12. Environment Configuration Loading (envConfig.ts, lines 25-70)

```typescript
export function loadEnvConfig(): EnvironmentConfig {
  const requiredKeys = ['KAKAO_TALK_API_KEY', 'GEMINI_API_KEY'];
  const missingKeys: string[] = [];

  // Check required keys
  for (const key of requiredKeys) {
    if (!process.env[key]) {
      missingKeys.push(key);
    }
  }

  if (missingKeys.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingKeys.join(', ')}. ` +
        `Please create a .env file with all required keys. ` +
        `See .env.example for template.`
    );
  }

  const supabaseEnabled = process.env.SUPABASE_ENABLED === 'true';

  if (supabaseEnabled && !process.env.SUPABASE_URL) {
    throw new Error(
      'SUPABASE_URL is required when SUPABASE_ENABLED=true. ' +
        'Please set SUPABASE_URL in .env file.'
    );
  }

  // ... more validation ...

  return {
    kakaoTalkApiKey: process.env.KAKAO_TALK_API_KEY!,
    geminiApiKey: process.env.GEMINI_API_KEY!,
    newsApiKey: process.env.NEWS_API_KEY,
    vercelEnv: (process.env.VERCEL_ENV as 'development' | 'production' | 'preview') || 'production',
    logLevel: (process.env.LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error') || 'info',
    supabaseEnabled,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseKey: process.env.SUPABASE_KEY,
  };
}
```

### Validation Strategy:
- Fail-fast on missing required keys
- Conditional validation for optional features
- Clear error messages with helpful guidance
- Type-safe return value with defaults

---

## Summary of Key Patterns

| Pattern | Location | Purpose |
|---------|----------|---------|
| Retry with backoff | retryLogic.ts | Resilience for transient failures |
| Error classification | errorHandler.ts | Determine retry strategy |
| Credential masking | logger.ts, credentialMasking.ts | Security/privacy |
| Graceful degradation | cron.ts, newsAggregator.ts | Continue with partial data |
| Validation at boundaries | newsAggregator.ts | Ensure data quality |
| Structured logging | logger.ts | Debugging and monitoring |
| Service abstraction | newsAggregator.ts | Easy to swap implementations |
| Configuration management | envConfig.ts, constants.ts | Externalized configuration |

