# Daily Economic News Summary to KakaoTalk

매일 아침 8시 한국 및 해외 주요 경제뉴스 5개를 한국말로 요약해서 카카오톡으로 보내주는 앱입니다.

## 📋 Features

- ✅ 매일 8AM KST 자동 실행
- ✅ 한국 + 해외 경제뉴스 자동 수집
- ✅ Google Gemini API를 이용한 한국어 자동 요약
- ✅ KakaoTalk으로 직접 메시지 전송
- ✅ API 실패 자동 재시도 (지수 백오프)
- ✅ Vercel 서버리스 배포

## 🚀 Quick Start

### 1. Prerequisites

- Node.js 18+
- npm or yarn
- KakaoTalk REST API Key
- Google Gemini API Key

### 2. Setup

```bash
# Clone repository
git clone <your-repo-url>
cd <repo-directory>

# Install dependencies
npm install

# Create .env file
cp .env.example .env

# Edit .env with your API keys
# KAKAO_TALK_API_KEY=your_key
# GEMINI_API_KEY=your_key
# etc.
```

### 3. Local Development

```bash
# Run tests
npm test

# Watch mode
npm run test:watch

# Lint and format
npm run lint:fix
npm run format
```

### 4. Manual Execution (Test)

```bash
# Start dev server
npm run dev

# In another terminal, trigger cron manually
curl http://localhost:3000/api/cron
```

### 5. Deploy to Vercel

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy
vercel deploy --prod

# Set environment variables in Vercel dashboard
# Deploy again after setting env vars
vercel deploy --prod
```

## 📁 Project Structure

```
src/
├── api/
│   └── cron.ts                 # Vercel Cron endpoint
├── services/
│   ├── newsAggregator.ts       # Fetch news from sources
│   ├── summarizer.ts           # Gemini API summarization
│   ├── kakaoTalkClient.ts      # KakaoTalk message delivery
│   └── deliveryLogger.ts       # Optional Supabase logging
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

## 🔧 Configuration

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `KAKAO_TALK_API_KEY` | Yes | - | KakaoTalk API Key |
| `GEMINI_API_KEY` | Yes | - | Google Gemini API Key |
| `NEWS_API_KEY` | No | - | NewsAPI.org API Key |
| `SUPABASE_ENABLED` | No | false | Enable Supabase logging |
| `SUPABASE_URL` | No | - | Supabase URL (if enabled) |
| `SUPABASE_KEY` | No | - | Supabase Key (if enabled) |
| `VERCEL_ENV` | No | production | Environment (development/production/preview) |
| `LOG_LEVEL` | No | info | Log level (debug/info/warn/error) |

### Cron Schedule

```
Cron Expression: 0 23 * * *
UTC Time: 23:00 (11 PM)
KST Time: 08:00 (8 AM next day, UTC+9)
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run specific test file
npm test newsAggregator.test.ts

# Run with coverage
npm run test:coverage

# UI mode
npm run test:ui
```

## 📊 Implementation Progress

### Phase 1: Setup ✅
- [x] Node.js project initialization
- [x] TypeScript configuration
- [x] Directory structure
- [x] ESLint & Prettier setup
- [x] Vitest configuration
- [x] Vercel Cron configuration

### Phase 2: Foundational (Coming)
- [ ] Environment configuration
- [ ] Logger utility
- [ ] Retry logic with circuit breaker
- [ ] Type definitions
- [ ] Error handling

### Phase 3: User Story 1 (Coming)
- [ ] News aggregator service
- [ ] Summarizer service (Gemini API)
- [ ] KakaoTalk client service
- [ ] Cron handler endpoint
- [ ] Integration tests

### Phase 4: User Story 2 (Coming)
- [ ] Enhanced error handling
- [ ] Retry mechanism
- [ ] Failure logging

### Phase 5: User Story 3 (Coming)
- [ ] Credential security
- [ ] Credential masking
- [ ] Security audit

## 🐛 Troubleshooting

### "API Key not found" error
- Verify `.env` file exists in root directory
- Check API key format and values
- Run `npm run dev` to ensure env vars are loaded

### Tests failing
- Ensure all dependencies installed: `npm install`
- Check Node.js version: `node --version` (should be 18+)
- Clear node_modules: `rm -rf node_modules && npm install`

### Message not sent to KakaoTalk
- Verify KakaoTalk API key is valid
- Check KakaoTalk business account is active
- Review logs for API response errors
- Ensure message format is correct (<2000 chars)

## 📚 Documentation

- **[Design Documents](specs/001-daily-news/)** - Feature spec, plan, research, data model, contracts
- **[Quickstart Guide](specs/001-daily-news/quickstart.md)** - Detailed setup and testing guide
- **[Implementation Plan](specs/001-daily-news/plan.md)** - Technical architecture and decisions

## 📝 License

MIT

## 👨‍💻 Development

```bash
# Feature branches
git checkout -b 001-daily-news

# Make changes, test, commit
git add .
git commit -m "feat: add feature description"

# Push and create PR
git push origin 001-daily-news
```

## 📞 Support

For issues and questions, please refer to the design documents in `/specs/001-daily-news/`.
