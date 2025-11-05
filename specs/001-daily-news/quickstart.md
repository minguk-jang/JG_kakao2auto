# Quickstart Guide: Daily Economic News Delivery

**Purpose**: Quick reference for developers to understand and run the project locally

---

## Prerequisites

- Node.js 18+
- npm or yarn
- Vercel CLI (for local testing of cron functions)
- Git

---

## API Keys & Credentials

You'll need these credentials to run the application:

### 1. KakaoTalk REST API Key

1. Go to [Kakao Developers](https://developers.kakao.com/)
2. Create an application and get the REST API Key
3. Enable "KakaoTalk" channel
4. Grant necessary permissions

### 2. Google Gemini API Key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey)
2. Create API key
3. Enable the Generative Language API

### 3. NewsAPI Key (Optional)

1. Go to [NewsAPI.org](https://newsapi.org/)
2. Sign up for free tier
3. Get your API key

---

## Setup Instructions

### 1. Clone Repository & Install Dependencies

```bash
git clone <repository-url>
cd <repo-directory>

npm install
```

### 2. Create .env File

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` with your API keys:

```env
# KakaoTalk API
KAKAO_TALK_API_KEY=your_kakao_api_key_here

# Gemini API
GEMINI_API_KEY=your_gemini_api_key_here

# NewsAPI (optional)
NEWS_API_KEY=your_newsapi_key_here

# Supabase (optional)
SUPABASE_ENABLED=false
# SUPABASE_URL=your_supabase_url
# SUPABASE_KEY=your_supabase_anon_key

# Environment
VERCEL_ENV=development
LOG_LEVEL=debug
```

### 3. Install Vercel CLI (for local cron testing)

```bash
npm install -g vercel
```

---

## Project Structure

```
src/
├── api/
│   └── cron.ts                 # Main Vercel cron endpoint
├── services/
│   ├── newsAggregator.ts       # Fetch news from sources
│   ├── summarizer.ts           # Gemini summarization
│   ├── kakaoTalkClient.ts      # Send messages
│   └── deliveryLogger.ts       # Optional logging
├── models/
│   ├── NewsArticle.ts
│   └── DeliverySummary.ts
├── utils/
│   ├── envConfig.ts
│   ├── logger.ts
│   └── retryLogic.ts
└── config/
    └── constants.ts

tests/
├── unit/                       # Unit tests
├── integration/                # Integration tests
└── fixtures/                   # Test data
```

---

## Running Locally

### Development Mode

```bash
# Start development server with file watching
npm run dev

# In another terminal, manually trigger the cron job
curl http://localhost:3000/api/cron
```

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm test -- --coverage

# Run specific test file
npm test newsAggregator.test.ts

# Watch mode for TDD
npm test -- --watch
```

### Manual Execution

To manually trigger the daily news job outside of the scheduled 8 AM time:

```bash
# Direct curl request
curl -X GET http://localhost:3000/api/cron

# Or with Vercel CLI
vercel env pull  # Pull environment variables
npm run dev      # Start server
```

---

## Testing the Full Flow

### 1. Unit Tests (Individual Services)

```bash
npm test -- newsAggregator.test.ts    # Test news fetching
npm test -- summarizer.test.ts        # Test summarization
npm test -- kakaoTalkClient.test.ts   # Test KakaoTalk delivery
```

### 2. Integration Tests

```bash
npm test -- cron.integration.test.ts  # Full flow test
```

### 3. Manual End-to-End Test

```bash
# 1. Set up .env with test credentials
# 2. Run the cron endpoint
curl -X GET http://localhost:3000/api/cron

# 3. Check the response and logs
# 4. Verify message arrived in KakaoTalk (if not using mock)
# 5. Check logs for any errors

# Example response:
# {
#   "status": "success",
#   "message": "Daily news delivered successfully",
#   "articlesDelivered": 5,
#   "executionTime": 4523
# }
```

---

## Key Configuration Points

### Timezone

The cron job runs at **11 PM UTC** (which is **8 AM KST**):

```
Cron expression: 0 23 * * *
UTC: 23:00 (11 PM)
KST: 08:00 (8 AM next day, UTC+9)
```

### News Sources Priority

1. **Korean News**: Prioritize local Korean economic sites
2. **International News**: Use NewsAPI for global coverage
3. **Fallback**: If sources unavailable, use cached data from yesterday

### Article Selection

- Fetch 20+ articles from all sources
- Filter for economic/business category
- Score by relevance and recency
- Select top 5 articles

### Summarization Settings

```json
{
  "maxCharacters": 150,
  "minCharacters": 50,
  "language": "ko",
  "temperature": 0.7,
  "tone": "professional, concise"
}
```

### Retry Configuration

- **Max attempts**: 3
- **Backoff**: Exponential (1s, 2s, 4s)
- **Circuit breaker**: Open after 5 consecutive failures for 5 minutes

---

## Logging

### Log Levels

- `debug`: Detailed execution flow
- `info`: Key events (news fetched, summary generated, message sent)
- `warn`: Recoverable issues (failed article, retry attempt)
- `error`: Critical failures (API errors, delivery failed)

### Log Format

```json
{
  "timestamp": "2025-11-06T08:00:00Z",
  "level": "info",
  "message": "Daily news delivery started",
  "context": {
    "executionId": "a12cd34-1234-5678-1234-567890123456",
    "attempt": 1
  }
}
```

### Viewing Logs

```bash
# Local development
npm run dev  # Logs to stdout

# Vercel deployment
vercel logs  # View production logs

# Or check Vercel dashboard
# https://vercel.com/dashboard → Your Project → Logs
```

---

## Deployment to Vercel

### 1. Connect Repository

```bash
vercel link
```

### 2. Set Environment Variables

```bash
vercel env add KAKAO_TALK_API_KEY
vercel env add GEMINI_API_KEY
vercel env add NEWS_API_KEY
vercel env add SUPABASE_URL      # if using Supabase
vercel env add SUPABASE_KEY       # if using Supabase
```

### 3. Deploy

```bash
vercel deploy --prod
```

### 4. Verify Cron Job

```bash
# Check cron configuration
cat vercel.json

# View deployments
vercel list

# Check cron logs
vercel logs --follow
```

---

## Troubleshooting

### Issue: API Key Not Found

**Solution**:
- Verify `.env` file exists in root directory
- Run `echo $KAKAO_TALK_API_KEY` to check environment variable
- Restart dev server after updating `.env`

### Issue: News Sources Returning Empty

**Solution**:
- Check network connectivity
- Verify NewsAPI key and rate limit
- Check if news sources are accessible
- Review logs for specific API errors

### Issue: Gemini Summarization Failing

**Solution**:
- Verify Gemini API key is valid
- Check rate limits (15 req/min for free tier)
- Ensure article content is valid UTF-8
- Try with shorter article text

### Issue: KakaoTalk Message Not Received

**Solution**:
- Verify API key is correct
- Check if KakaoTalk business account is active
- Verify message format (max 2000 characters)
- Check delivery logs for error details
- Verify recipient user ID is correct

### Issue: Cron Job Not Running at Expected Time

**Solution**:
- Verify vercel.json has correct cron expression
- Confirm timezone setting (should be 0 23 * * * for 8 AM KST)
- Check Vercel logs for execution history
- Verify deployment is on Production environment

---

## Environment Variables Reference

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `KAKAO_TALK_API_KEY` | Yes | - | KakaoTalk API authentication |
| `GEMINI_API_KEY` | Yes | - | Google Gemini API authentication |
| `NEWS_API_KEY` | No | - | NewsAPI.org authentication |
| `SUPABASE_ENABLED` | No | false | Enable optional Supabase logging |
| `SUPABASE_URL` | No (if enabled) | - | Supabase project URL |
| `SUPABASE_KEY` | No (if enabled) | - | Supabase anon key |
| `VERCEL_ENV` | No | production | Environment (development/production/preview) |
| `LOG_LEVEL` | No | info | Logging verbosity |

---

## Next Steps After Setup

1. **Run tests**: `npm test` to verify all components
2. **Manual test**: Trigger cron endpoint to see full flow
3. **Monitor logs**: Watch logs during execution
4. **Deploy to Vercel**: Set up production deployment
5. **Monitor in production**: Check Vercel logs daily for first week

---

## Support & Documentation

- **Feature Specification**: See `spec.md`
- **Implementation Plan**: See `plan.md`
- **Data Model**: See `data-model.md`
- **External APIs**: See `contracts/external-apis.md`
- **Internal APIs**: See `contracts/internal-api.ts`

