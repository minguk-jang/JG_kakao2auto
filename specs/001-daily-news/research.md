# Phase 0 Research: Daily Economic News Summary to KakaoTalk

**Status**: Complete
**Date**: 2025-11-06

## Research Findings

### 1. News Source Integration

**Decision**: Combination approach - use both public News APIs and direct Korean financial news source scraping

**Rationale**:
- NewsAPI.org or Finnhub provides reliable international economic news with filtering
- Direct scraping/API integration with Korean sources (한국경제TV, 조선비즈) for local content
- Hybrid approach ensures comprehensive coverage of both markets

**Alternatives Considered**:
- Pure web scraping: More fragile, requires constant maintenance
- Single API provider: Limited local Korean news coverage
- Hybrid approach ✓: Best coverage, balanced reliability

**Implementation Details**:
- NewsAPI.org (free tier: 100 req/day) for international economic news
- Korean financial site APIs or RSS feeds for local Korean news
- Fallback to direct HTTP calls if APIs unavailable

---

### 2. News Summarization - Gemini API Usage

**Decision**: Use Gemini API with structured prompt for Korean language summarization

**Rationale**:
- Gemini API supports Korean language natively
- Better cost than enterprise solutions
- Flexible rate limiting suitable for once-daily execution
- Supports batch processing for multiple articles

**Alternatives Considered**:
- OpenAI GPT-4: Higher cost, similar capability
- Claude API: Higher latency for daily use case
- Local LLM: Requires hosting, operational complexity
- Gemini API ✓: Best balance of cost, capability, and ease of integration

**Implementation Details**:
- Prompt template: "Summarize this economic news in Korean (under 150 characters), focusing on key facts and market impact"
- Error handling: If one article fails to summarize, proceed with others
- Batch calling for efficiency (up to 5 articles per batch)

---

### 3. KakaoTalk Delivery via REST API

**Decision**: Use KakaoTalk Business Message API for scheduled delivery

**Rationale**:
- Officially supported API for 1:1 messaging
- Reliable delivery with retry capabilities
- Supports rich formatting (text, links)
- Standard authentication via API key

**Alternatives Considered**:
- KakaoTalk Bot API: Limited to bot-initiated conversations
- Direct message (friend add): Not suitable for automated service
- Business Message API ✓: Purpose-built for this use case

**Implementation Details**:
- Endpoint: `https://kapi.kakao.com/v2/api/talk/memo/default/send`
- Authentication: KakaoTalk API key in environment variable
- Message format: Text with newlines + embedded links
- Rate limit: Typically 1000 messages/day for business accounts (sufficient for single daily message)

---

### 4. Scheduled Execution - Vercel Cron

**Decision**: Use Vercel's native Cron function for 8 AM KST daily execution

**Rationale**:
- No need for external scheduler (AWS EventBridge, Heroku Scheduler)
- Integrated with Vercel deployment platform
- Reliable execution within Vercel infrastructure
- Costs included in Vercel pricing

**Alternatives Considered**:
- AWS EventBridge: Additional AWS infrastructure management
- GitHub Actions: Less reliable for precise timing
- Heroku Scheduler: Requires separate Heroku account
- Vercel Cron ✓: Simplest integrated solution for Vercel deployment

**Implementation Details**:
- Vercel function: `api/cron.ts`
- Cron expression: `0 8 * * *` (8 AM UTC, adjusted to KST offset)
- Note: Vercel processes cron in UTC, so 8 AM KST = 11 PM UTC previous day
- Actual cron: `0 23 * * *` for 11 PM UTC = 8 AM KST+1

---

### 5. Error Handling & Retry Strategy

**Decision**: Implement exponential backoff retry with circuit breaker pattern

**Rationale**:
- Handles transient failures (network timeouts, temporary API unavailability)
- Prevents cascading failures with circuit breaker
- Respects API rate limits

**Alternatives Considered**:
- No retry: Fragile, single point of failure
- Fixed interval retry: Doesn't respect rate limiting
- Exponential backoff ✓: Industry standard, respects rate limits
- Circuit breaker ✓: Prevents overwhelming failed services

**Implementation Details**:
- Retry attempts: 3 attempts maximum
- Backoff formula: 2^(attempt) seconds (1s, 2s, 4s)
- Circuit breaker: Open after 5 consecutive failures, reset after 5 minutes
- Logging: Log each retry attempt with error details

---

### 6. Database & Logging - Supabase Optional

**Decision**: Optional Supabase PostgreSQL for delivery logging and analytics

**Rationale**:
- MVP doesn't require database (logs in stdout sufficient)
- Supabase optional for future tracking and analytics
- Easy to add later without architecture changes
- Free tier sufficient for single daily execution

**Alternatives Considered**:
- Required database: Over-engineering for MVP
- No logging: Difficult to debug and track issues
- Optional Supabase ✓: Scalable path without over-engineering MVP

**Implementation Details**:
- Optional: Delivery logs table with timestamp, status, error details
- Optional: User preferences table for future customization
- MVP: Skip database, use environment variable for configuration flag
- Integration point: Isolated in `deliveryLogger.ts` service

---

### 7. Technology Stack Summary

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| Runtime | Node.js 18+ | Vercel native, good library ecosystem |
| Language | TypeScript | Type safety, better IDE support |
| Testing | Jest/Vitest | Fast, popular, Node.js standard |
| News Sources | NewsAPI + Korean scrapers | Best coverage of Korean + international news |
| Summarization | Gemini API | Korean support, cost-effective |
| Delivery | KakaoTalk REST API | Official, reliable, purpose-built |
| Scheduling | Vercel Cron | Integrated, no external dependencies |
| Logging | Console + optional Supabase | Simple MVP, scalable future |
| Environment | .env files | Secure credential management |

---

## Resolved Clarifications

All technical decisions have been made and documented above. No outstanding NEEDS CLARIFICATION items remain.

**Next Phase**: Phase 1 Design (data-model.md, contracts, quickstart.md)
