# Implementation Plan: Daily Economic News Summary to KakaoTalk

**Branch**: `001-daily-news` | **Date**: 2025-11-06 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/001-daily-news/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/commands/plan.md` for the execution workflow.

## Summary

Build a serverless daily economic news aggregation and delivery system that fetches Korean and international economic news, summarizes them in Korean using Gemini API, and sends the summary to users via KakaoTalk at 8 AM KST. The system runs on Vercel with optional Supabase for logging and tracking delivery history. It handles API failures gracefully with retry logic and maintains credential security through environment variables.

## Technical Context

**Language/Version**: Node.js 18+ (TypeScript recommended)
**Primary Dependencies**:
  - Vercel Functions (serverless execution)
  - Gemini API (news summarization)
  - KakaoTalk REST API (message delivery)
  - News API / Web scraping (news aggregation)
  - Supabase (optional: delivery logging)

**Storage**: Supabase PostgreSQL (optional for delivery logs, user preferences)
**Testing**: Jest/Vitest for unit tests, integration tests for API interactions
**Target Platform**: Vercel serverless functions (Node.js runtime)
**Project Type**: Serverless backend + scheduled jobs
**Performance Goals**:
  - News fetch + summarization + delivery within 5 minutes
  - Handle 1000+ concurrent daily users without scaling issues
  - Sub-second response for individual news API calls

**Constraints**:
  - Credentials must be stored as environment variables (never hardcoded)
  - API rate limits from KakaoTalk and Gemini APIs
  - 8 AM KST execution window (once daily)

**Scale/Scope**:
  - Single daily scheduled job execution
  - Up to 5 news articles per summary
  - Estimated deployment: ~2-3 weeks for MVP

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Status**: ✅ No constitution currently defined. This is the first feature in the project. Proceeding with standard practices:
- Clear separation of concerns (news fetching, summarization, delivery)
- Security-first approach (environment variables for credentials)
- Observable and testable components
- Graceful error handling and retry logic

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── api/
│   └── cron.ts                    # Vercel Cron endpoint for 8 AM KST execution
├── services/
│   ├── newsAggregator.ts          # Fetch news from Korean & international sources
│   ├── summarizer.ts              # Gemini API integration for summarization
│   ├── kakaoTalkClient.ts         # KakaoTalk REST API integration
│   └── deliveryLogger.ts          # Supabase integration for logging (optional)
├── models/
│   ├── NewsArticle.ts             # News article data structure
│   └── DeliverySummary.ts         # Daily summary structure
├── utils/
│   ├── envConfig.ts               # Environment variable loading
│   ├── logger.ts                  # Structured logging
│   └── retryLogic.ts              # Exponential backoff retry handler
└── config/
    └── constants.ts               # Configuration constants

tests/
├── unit/
│   ├── newsAggregator.test.ts
│   ├── summarizer.test.ts
│   └── kakaoTalkClient.test.ts
├── integration/
│   ├── cron.integration.test.ts
│   └── endToEnd.test.ts
└── fixtures/
    └── mockNews.json              # Test data for news articles
```

**Structure Decision**: Serverless monolithic backend. Single Vercel function handles the daily cron job. Services are modular for testability and maintainability. Optional Supabase integration isolated to separate service for easy enabling/disabling.

## Complexity Tracking

No violations or special complexity justifications needed. Architecture is minimal and straightforward:
- Single Vercel function for cron job execution
- Modular services for separation of concerns
- Optional Supabase integration (feature flag)
- No multi-project or complex patterns required

---

## Phase 0 Outputs

- ✅ **research.md**: Technology decisions and rationale documented
  - News source integration strategy
  - Gemini API for summarization
  - KakaoTalk Business Message API for delivery
  - Vercel Cron for scheduling
  - Error handling and retry strategy

## Phase 1 Outputs

- ✅ **data-model.md**: Entity definitions and relationships
  - NewsArticle: Raw article data
  - SummaryArticle: Article with Korean summary
  - DailySummary: Complete daily message
  - DeliveryLog: Optional logging records

- ✅ **contracts/internal-api.ts**: TypeScript interfaces for internal services
  - Service contracts and data structures
  - Error handling interfaces
  - Configuration contracts

- ✅ **contracts/external-apis.md**: Third-party API specifications
  - KakaoTalk REST API details
  - Gemini API request/response formats
  - NewsAPI integration
  - Vercel Cron configuration
  - Rate limiting and error handling

- ✅ **quickstart.md**: Developer setup and testing guide
  - Prerequisites and credential setup
  - Local development instructions
  - Testing procedures
  - Deployment to Vercel
  - Troubleshooting guide

- ✅ **Agent Context**: Updated CLAUDE.md with technology stack and database info

---

## Next Steps

Run `/speckit.tasks` to generate implementation tasks from this plan.

Phase 2 output will be `tasks.md` with:
- Prioritized implementation tasks
- Dependencies between tasks
- Estimated effort for each task
- Testing strategy for each task
