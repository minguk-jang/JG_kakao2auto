# Tasks: Daily Economic News Summary to KakaoTalk

**Input**: Design documents from `/specs/001-daily-news/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Tests are OPTIONAL - only included if explicitly requested in feature specification. This project focuses on functionality with integration testing.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Single Vercel project**: `src/`, `tests/` at repository root
- Paths assume Node.js/TypeScript serverless architecture

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [ ] T001 Initialize Node.js 18+ project with TypeScript and npm dependencies in package.json
- [ ] T002 [P] Create directory structure per plan.md: src/{api,services,models,utils,config}, tests/{unit,integration,fixtures}
- [ ] T003 [P] Configure tsconfig.json for Node.js serverless compilation with strict type checking
- [ ] T004 [P] Setup .gitignore to exclude .env, node_modules, build artifacts
- [ ] T005 [P] Create .env.example with placeholder values for all required API keys (KAKAO_TALK_API_KEY, GEMINI_API_KEY, NEWS_API_KEY, SUPABASE_ENABLED)
- [ ] T006 Setup Jest/Vitest configuration in vitest.config.ts
- [ ] T007 [P] Configure ESLint and Prettier for code quality and formatting
- [ ] T008 Create vercel.json with cron job configuration for 8 AM KST execution (cron: "0 23 * * *")
- [ ] T009 Create README.md with project overview and quick setup instructions

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T010 [P] Implement environment configuration loader in src/utils/envConfig.ts that safely reads and validates all required API keys
- [ ] T011 [P] Create structured logger utility in src/utils/logger.ts with support for debug, info, warn, error levels
- [ ] T012 [P] Implement retry logic with exponential backoff in src/utils/retryLogic.ts (max 3 attempts, 1s-4s delays, circuit breaker)
- [ ] T013 [P] Define TypeScript types and interfaces in src/contracts/internal-api.ts (NewsArticle, SummaryArticle, DailySummary, DeliveryLog, ServiceError)
- [ ] T014 Create configuration constants in src/config/constants.ts (max articles per summary: 5, summary length limits: 50-150 chars, timezone: KST)
- [ ] T015 Setup error handling middleware in src/utils/errorHandler.ts with classified errors (retryable vs permanent)
- [ ] T016 Create mock data fixtures in tests/fixtures/mockNews.json with sample Korean and international economic news articles

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Receive Daily Economic News Summary (Priority: P1) 🎯 MVP

**Goal**: Every morning at 8 AM, user receives KakaoTalk message with up to 5 Korean economic news summaries with links

**Independent Test**: Configure API keys, manually trigger `/api/cron` endpoint, verify KakaoTalk message received with formatted summaries and links

### Implementation for User Story 1

- [ ] T017 [P] [US1] Create NewsArticle model in src/models/NewsArticle.ts with fields: id, title, source, url, publishedAt, content, language, category, and validation methods
- [ ] T018 [P] [US1] Create DeliverySummary model in src/models/DeliverySummary.ts with fields: id, date, articles, createdAt, messagePreview, status, deliveryAttempts, lastError
- [ ] T019 [US1] Implement newsAggregator service in src/services/newsAggregator.ts to:
  - Fetch Korean economic news (implement 1 source: NewsAPI.org for MVP, add more Korean sources in P2)
  - Fetch international economic news (NewsAPI.org with country filters)
  - Score articles by relevance and recency
  - Return top 5 articles as NewsArticle[] with error handling for failed sources
- [ ] T020 [US1] Implement summarizer service in src/services/summarizer.ts to:
  - Call Gemini API with prompt: "Summarize this economic news in Korean (50-150 characters, no line breaks): [CONTENT]"
  - Generate Korean summary for each article
  - Validate summary length (50-150 characters)
  - Handle API errors gracefully (skip article if summarization fails)
  - Return SummaryArticle[] with timestamp
- [ ] T021 [US1] Implement kakaoTalkClient service in src/services/kakaoTalkClient.ts to:
  - Build formatted message from SummaryArticle[] with: emoji, date, numbered list, article source+summary+link
  - Call KakaoTalk REST API endpoint: POST https://kapi.kakao.com/v2/api/talk/memo/default/send
  - Send credentials via Authorization header (Bearer token from env)
  - Return success/failure response with request ID
  - Handle rate limiting (HTTP 429) and authentication errors (HTTP 401)
- [ ] T022 [US1] Create main cron handler in src/api/cron.ts (Vercel function) to:
  - Execute daily at 8 AM KST via Vercel Cron
  - Call newsAggregator → summarizer → kakaoTalkClient in sequence
  - Log execution with timestamp and execution ID
  - Return HTTP 200 with { status: "success", articlesDelivered: number, executionTime: ms }
  - Handle errors and log details for debugging
- [ ] T023 [US1] Add logging to all User Story 1 operations:
  - newsAggregator: Log news fetch attempts, source failures, final article count
  - summarizer: Log summary generation for each article, API calls, failures
  - kakaoTalkClient: Log message formatting, API call, delivery status
  - cron handler: Log execution start/end, overall status
- [ ] T024 [US1] Create integration test in tests/integration/cron.integration.test.ts to verify:
  - With mock credentials and news API, cron endpoint returns success
  - Message formatting is correct (emoji, dates, links all present)
  - Up to 5 articles are included
  - All summaries are in Korean
  - Can be run independently by triggering `/api/cron` manually

**Checkpoint**: User Story 1 should be fully functional and testable independently. At this point, user can deploy and receive daily news.

---

## Phase 4: User Story 2 - Handle Failed Delivery (Priority: P2)

**Goal**: System handles API failures gracefully, retries failed deliveries, and logs/notifies errors

**Independent Test**: Simulate API failures (invalid credentials, network timeout), verify system retries and logs errors appropriately

### Implementation for User Story 2

- [ ] T025 [P] [US2] Implement retry wrapper in src/utils/retryLogic.ts if not already complete:
  - Apply to newsAggregator.fetchNews() with 3 attempts for network errors
  - Apply to summarizer.generateSummaries() with 3 attempts for Gemini API errors
  - Apply to kakaoTalkClient.sendMessage() with 3 attempts for KakaoTalk API errors
  - Exponential backoff: 1s, 2s, 4s delays
  - Log each retry attempt with context (attempt #, error, next retry in X seconds)
- [ ] T026 [US2] Enhance newsAggregator service in src/services/newsAggregator.ts to:
  - Handle unreachable news sources gracefully (try multiple sources, proceed with available ones)
  - If 1-2 sources fail, continue with others (don't fail completely)
  - Log source failures with details
  - Return partial results (3-5 articles from working sources) instead of error
- [ ] T027 [US2] Enhance summarizer service in src/services/summarizer.ts to:
  - If Gemini API fails for one article, skip it and summarize remaining articles
  - Continue with 1-5 articles instead of failing on first error
  - Log which articles failed summarization
  - Track and report summary failures
- [ ] T028 [US2] Enhance kakaoTalkClient service in src/services/kakaoTalkClient.ts to:
  - Implement retry logic for failed delivery (up to 3 attempts)
  - Distinguish between retryable errors (429, 500) and permanent errors (401, 400)
  - Log each delivery attempt with status code and error details
  - Return detailed error info (error code, message, retryable flag) on failure
- [ ] T029 [US2] Update cron handler in src/api/cron.ts to:
  - Catch errors from each stage (news aggregation, summarization, delivery)
  - Log detailed error context (which service failed, why)
  - If delivery fails after retries: Log failure alert with error details
  - Return HTTP 200 with status="partial_failure" or "complete_failure" with error details
- [ ] T030 [US2] Create error logging in src/utils/logger.ts if not complete:
  - Log all API errors with: timestamp, service name, error code, message, context
  - Include request/response details for debugging
  - Format: JSON logs for easy parsing by monitoring systems
  - Never log sensitive data (API keys, credentials)
- [ ] T031 [US2] Add failure handling tests in tests/integration/errorHandling.test.ts:
  - Test news source failure → system continues with other sources
  - Test Gemini API failure → system skips article and continues
  - Test KakaoTalk API failure → system retries 3 times with exponential backoff
  - Test all services fail → system returns complete_failure status and logs alert
  - Test partial failures → system delivers partial message (3 articles instead of 5)

**Checkpoint**: User Story 2 complete. System is now resilient to temporary API failures and logs issues for debugging.

---

## Phase 5: User Story 3 - Maintain API Credentials Securely (Priority: P1)

**Goal**: API credentials stored safely in environment variables, never exposed in code or logs

**Independent Test**: Verify credentials loaded from .env only, never appear in logs/code, deployment uses Vercel secrets

### Implementation for User Story 3

- [ ] T032 [US3] Review envConfig.ts in src/utils/envConfig.ts (created in Phase 2) to ensure:
  - All credentials loaded from environment variables (KAKAO_TALK_API_KEY, GEMINI_API_KEY, NEWS_API_KEY)
  - Throws error if required keys missing (fail fast on startup)
  - No default values for sensitive credentials
  - Return config object with typed keys
- [ ] T033 [US3] Create credential masking utility in src/utils/credentialMasking.ts:
  - Mask API keys in logs (show first 4 chars + "****"): "KAKAO_****")
  - Never log full API keys or credentials
  - Use for all error messages, logging statements
- [ ] T034 [US3] Audit all services for credential exposure in src/services/:
  - newsAggregator.ts: Verify API keys only passed to external API calls, not logged
  - summarizer.ts: Verify Gemini API key only used in request headers, not in logs
  - kakaoTalkClient.ts: Verify KakaoTalk API key only used in Authorization header, not logged
  - deliveryLogger.ts (optional): Verify Supabase credentials handled securely
- [ ] T035 [US3] Update logger in src/utils/logger.ts to:
  - Filter out sensitive values before logging (detect API key patterns)
  - Never log Authorization headers or credential objects
  - Sanitize error messages and stack traces
  - Test logging doesn't expose secrets even in error cases
- [ ] T036 [US3] Create setup guide in docs/CREDENTIALS_SETUP.md with:
  - How to create Vercel secrets for production deployment
  - How to configure .env file locally (never commit to git)
  - How to verify credentials are loaded correctly
  - How to audit logs for credential exposure
- [ ] T037 [US3] Add .env file validation in src/config/constants.ts:
  - Check all required env vars present at startup
  - Validate format (non-empty strings)
  - Throw error with helpful message if validation fails
  - This acts as security gate before any API calls
- [ ] T038 [US3] Create security test in tests/security/credentialSecurity.test.ts:
  - Verify all env vars required
  - Verify logger masks credentials in output
  - Verify no credentials appear in error messages
  - Verify no hardcoded credentials exist in codebase
  - Verify .env file not in git (check .gitignore)

**Checkpoint**: User Stories 1, 2, and 3 complete. System is now secure, reliable, and ready for production deployment.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories and prepare for production

- [ ] T039 [P] Add unit tests in tests/unit/:
  - newsAggregator.test.ts: Test article filtering logic, news source parsing, validation
  - summarizer.test.ts: Test summary length validation, Korean character handling, error cases
  - kakaoTalkClient.test.ts: Test message formatting, link validation, error responses
  - envConfig.test.ts: Test env var loading, validation, required keys checking
- [ ] T040 [P] Create comprehensive documentation in docs/:
  - docs/ARCHITECTURE.md: System design, component interactions, data flow
  - docs/API_INTEGRATION.md: How to integrate new news sources, Gemini API usage, KakaoTalk API details
  - docs/DEPLOYMENT.md: Vercel deployment steps, environment setup, monitoring logs
  - docs/TROUBLESHOOTING.md: Common issues and solutions
- [ ] T041 [P] Performance optimization:
  - Profile news aggregation (target: <2 min per source)
  - Optimize Gemini API calls (batch if possible, parallel processing)
  - Minimize KakaoTalk API latency (connection reuse)
  - Add performance metrics to logs (execution time, API call duration)
- [ ] T042 [P] Code quality and refactoring:
  - Run ESLint and fix all violations
  - Ensure all files follow TypeScript strict mode
  - Remove any debug code or console.log statements
  - Check code complexity and refactor if needed (especially summarizer, newsAggregator)
- [ ] T043 Optional: Supabase integration for delivery logging:
  - Create Supabase schema in docs/supabase-schema.sql if SUPABASE_ENABLED=true
  - Implement deliveryLogger.ts service to store delivery history
  - Add Supabase configuration to envConfig.ts
  - Track delivery success rate, error patterns for analytics
- [ ] T044 Run end-to-end validation from quickstart.md:
  - Set up local environment with .env file
  - Run `npm test` to verify all tests pass
  - Run `npm run dev` and manually trigger cron endpoint
  - Verify news are fetched, summarized, formatted correctly
  - Verify message can be sent to KakaoTalk (with test account if available)
- [ ] T045 [P] Create deployment checklist in docs/DEPLOYMENT_CHECKLIST.md:
  - Verify all required env vars set in Vercel
  - Verify .env file NOT in git repository
  - Run full test suite before deployment
  - Verify cron schedule correct (0 23 * * * for 8 AM KST)
  - Setup monitoring/alerting for delivery failures
- [ ] T046 Create CONTRIBUTING.md with development guidelines:
  - How to add new news sources
  - How to improve summarization prompt
  - How to handle new API errors
  - Testing requirements before submitting changes

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3-5)**: All depend on Foundational phase completion
  - User stories can then proceed in parallel (if staffed)
  - Or sequentially in priority order (P1 → P2 → P3)
- **Polish (Phase 6)**: Depends on all user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 2 (P2)**: Can start after Foundational (Phase 2) - Enhances User Story 1 but independently testable
- **User Story 3 (P1)**: Can start after Foundational (Phase 2) - Cross-cutting concern, independent of US1/US2

### Within Each User Story

- Models before services (T017-T018 before T019-T021)
- Services before cron handler (T019-T021 before T022)
- Implementation before testing (T019-T023 before T024)
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel (T002-T007)
- All Foundational tasks marked [P] can run in parallel (T010-T013)
- Models within US1 marked [P] can run in parallel (T017-T018)
- Once Foundational phase completes, user stories can start in parallel:
  - Developer A: User Story 1 (T017-T024)
  - Developer B: User Story 2 (T025-T031)
  - Developer C: User Story 3 (T032-T038)
- Polish tasks marked [P] can run in parallel (T039-T042, T045)

---

## Parallel Example: User Story 1 Setup

```bash
# Launch all models for User Story 1 together:
Task T017: "Create NewsArticle model in src/models/NewsArticle.ts"
Task T018: "Create DeliverySummary model in src/models/DeliverySummary.ts"

# After models complete, services can proceed in parallel:
Task T019: "Implement newsAggregator service in src/services/newsAggregator.ts"
Task T020: "Implement summarizer service in src/services/summarizer.ts"
Task T021: "Implement kakaoTalkClient service in src/services/kakaoTalkClient.ts"

# After services complete, integration:
Task T022: "Create cron handler in src/api/cron.ts"
Task T023: "Add logging to all operations"
Task T024: "Create integration test"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only) - Recommended Approach

1. **Complete Phase 1**: Setup (T001-T009) - ~4 hours
2. **Complete Phase 2**: Foundational (T010-T016) - ~6 hours
3. **Complete Phase 3**: User Story 1 (T017-T024) - ~12 hours
4. **STOP and VALIDATE**: Test User Story 1 independently
   - Set up .env with real API keys
   - Trigger `/api/cron` endpoint manually
   - Verify KakaoTalk message received with proper formatting
   - Check logs for issues
5. **Deploy to Vercel** if validated
   - Set Vercel env vars
   - Deploy and monitor first few executions

**Total MVP effort**: ~22 hours for working daily news delivery system

### Incremental Delivery (Recommended)

1. Complete Phase 1: Setup → Deploy infrastructure
2. Complete Phase 2: Foundational → Deploy core services (no-op without stories)
3. Add Phase 3: User Story 1 → Deploy daily news delivery (MVP!)
4. Add Phase 4: User Story 2 → Deploy resilient error handling
5. Add Phase 5: User Story 3 → Harden security
6. Add Phase 6: Polish → Production-ready

Each story adds value without breaking previous stories. Can stop and deploy at any story checkpoint.

### Parallel Team Strategy (2+ developers)

With multiple developers:

1. Team completes Phase 1 + Phase 2 together (~10 hours)
2. Once Foundational is done:
   - Developer A: User Story 1 (news delivery) - ~12 hours
   - Developer B: User Story 2 (error handling) - ~8 hours
   - Developer C: User Story 3 (security) - ~8 hours
3. All stories complete in parallel (~12 hours max vs 28 hours sequential)
4. Team together: Polish & Production readiness - ~8 hours

**Total parallel effort**: ~30 hours for fully complete system (vs 38+ sequential)

---

## Notes

- [P] tasks = different files, no dependencies between them
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Deploy after each major story completes (T024 is good MVP stopping point)
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break independence
- **MVP Recommendation**: Complete Phase 1 + Phase 2 + Phase 3, then deploy User Story 1 as working product
