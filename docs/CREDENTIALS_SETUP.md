# API 자격증명 설정 가이드

이 문서는 Daily Economic News Summary to KakaoTalk 애플리케이션의 API 자격증명을 안전하게 설정하는 방법을 설명합니다.

## 📋 필수 API 자격증명

다음 세 가지 API 자격증명이 필요합니다:

1. **KakaoTalk API Key** - 메시지 전송용
2. **Gemini API Key** - 뉴스 요약용
3. **NewsAPI Key** (선택사항) - 뉴스 수집용

## 🔐 로컬 개발 환경 설정

### 1단계: 환경 파일 생성

프로젝트 루트에 `.env` 파일을 생성합니다. `.env.example`을 템플릿으로 사용할 수 있습니다:

```bash
cp .env.example .env
```

### 2단계: `.env.example` 확인

`.env.example` 파일에는 다음과 같은 구조가 있어야 합니다:

```env
# KakaoTalk API Configuration
KAKAO_TALK_API_KEY=your_kakao_api_key_here
KAKAO_TALK_USER_ID=your_kakao_user_id

# Gemini AI API Configuration
GEMINI_API_KEY=your_gemini_api_key_here

# NewsAPI Configuration (optional)
NEWS_API_KEY=your_newsapi_key_here

# Logging Configuration
LOG_LEVEL=info

# Supabase Configuration (optional)
SUPABASE_ENABLED=false
# SUPABASE_URL=your_supabase_url
# SUPABASE_KEY=your_supabase_key

# Vercel Cron Secret (production only)
CRON_SECRET=your_cron_secret
```

### 3단계: 실제 자격증명 입력

`.env` 파일(로컬 개발용, **절대 커밋하지 마세요**)에 실제 API 키를 입력합니다:

```env
KAKAO_TALK_API_KEY=sk_live_your_actual_kakao_key_12345...
GEMINI_API_KEY=AIzaSy_your_actual_gemini_key_12345...
NEWS_API_KEY=your_actual_newsapi_key_12345...
KAKAO_TALK_USER_ID=your_kakao_user_id
LOG_LEVEL=debug
```

## 🚀 프로덕션 배포 (Vercel)

### 1단계: Vercel 환경 변수 설정

Vercel 대시보드에서 프로젝트 설정으로 이동:

1. **프로젝트 선택** → Settings → Environment Variables
2. 각 환경(Development, Preview, Production)에 대해 다음 변수를 추가합니다:

#### KakaoTalk Configuration
- **Name**: `KAKAO_TALK_API_KEY`
- **Value**: `sk_live_your_actual_key...`
- **Environments**: 모두 선택

#### Gemini API Configuration
- **Name**: `GEMINI_API_KEY`
- **Value**: `AIzaSy_your_actual_key...`
- **Environments**: 모두 선택

#### NewsAPI Configuration (선택사항)
- **Name**: `NEWS_API_KEY`
- **Value**: `your_newsapi_key...`
- **Environments**: 모두 선택

#### Cron Secret
- **Name**: `CRON_SECRET`
- **Value**: 무작위 복잡한 문자열 (예: `abc123def456ghi789jkl`)
- **Environments**: Production만 선택

#### Kakao User ID
- **Name**: `KAKAO_TALK_USER_ID`
- **Value**: `your_kakao_user_id`
- **Environments**: 모두 선택

### 2단계: Vercel Cron Job 설정

`vercel.json` 파일에서 cron job이 이미 구성되어 있습니다:

```json
{
  "crons": [{
    "path": "/api/cron",
    "schedule": "0 23 * * *"
  }]
}
```

- **Schedule**: `0 23 * * *` = 매일 23:00 UTC (08:00 KST)
- **Authorization**: Vercel는 자동으로 `Authorization: Bearer <CRON_SECRET>` 헤더를 추가합니다

### 3단계: Vercel 배포

```bash
# 환경 변수가 설정된 후 배포
git push

# 또는 수동 배포
vercel --prod
```

## 🔒 보안 모범 사례

### ✅ 해야 할 것

1. **환경 변수 사용**
   ```typescript
   const apiKey = process.env.GEMINI_API_KEY;
   ```

2. **민감한 데이터 마스킹**
   - 로그에는 `****` 마스킹 사용
   - 스택 추적에 키 노출 방지

3. **.gitignore에 .env 포함**
   ```
   # .gitignore
   .env
   .env.local
   .env.*.local
   ```

4. **.env.example 유지 관리**
   - 실제 값 없이 구조만 포함
   - 팀원이 어떤 변수가 필요한지 알 수 있도록

5. **환경 변수 검증**
   ```typescript
   // 애플리케이션 시작 시 검증
   const validation = validateEnvironmentVariables();
   if (!validation.valid) {
     console.error('Missing credentials:', validation.errors);
     process.exit(1);
   }
   ```

### ❌ 하지 말아야 할 것

1. **API 키 하드코딩**
   ```typescript
   // ❌ 절대 금지
   const KEY = "sk_live_12345...";
   ```

2. **.env 파일 커밋**
   ```bash
   # ❌ 절대 금지
   git add .env
   git commit -m "Add credentials"
   ```

3. **로그에 전체 API 키 출력**
   ```typescript
   // ❌ 절대 금지
   logger.info(`Using API key: ${apiKey}`);
   ```

4. **에러 메시지에 자격증명 노출**
   ```typescript
   // ❌ 절대 금지
   throw new Error(`API call failed with key: ${apiKey}`);
   ```

5. **소스 코드에 암호화되지 않은 키 저장**

## 🔍 자격증명 검증

### 로컬에서 검증

```bash
# 환경 변수가 올바르게 로드되었는지 확인
npm test

# 또는 직접 검증 실행
node -e "
const { validateEnvironmentVariables } = require('./dist/config/constants');
const result = validateEnvironmentVariables();
console.log('Valid:', result.valid);
if (result.errors.length > 0) {
  console.error('Errors:', result.errors);
}
"
```

### Vercel에서 검증

1. Vercel 대시보드 → 프로젝트 선택
2. **Deployments** 탭
3. 최신 배포 선택
4. **Functions** 탭에서 `/api/cron` 함수 확인
5. 로그에서 다음 메시지 확인:
   ```
   [INFO] Cron job started | {"executionId":"exec_...", "timestamp":"..."}
   ```

## 🛠️ API 자격증명 얻기

### KakaoTalk API Key

1. [Kakao Developer Console](https://developers.kakao.com) 접속
2. **내 애플리케이션** → **새 애플리케이션**
3. 앱 이름, 사업 카테고리 입력
4. **약관 동의** 후 생성
5. 앱 페이지에서:
   - **앱 키** 섹션에서 **REST API 키** 복사
   - **제품** → **카카오톡** → **나에게 메시지 보내기** 활성화
   - **사용자** → **사용자 관리** 에서 사용자 ID 확인

### Gemini API Key

1. [Google AI Studio](https://makersuite.google.com/app/apikey) 접속
2. **Create API Key** 클릭
3. **Create new secret key in Google Cloud** 선택
4. API 키 복사
5. [Google Cloud Console](https://console.cloud.google.com)에서:
   - Gemini API 활성화
   - 사용 제한 설정 (선택사항)

### NewsAPI Key

1. [NewsAPI.org](https://newsapi.org) 접속
2. **Get API Key** 클릭
3. 이메일 입력하여 가입
4. 할당된 API 키 복사
5. 선택: 개발/프로덕션 요청 제한 설정

## 🚨 자격증명 누출 대응

**만약 API 키가 실수로 노출된 경우:**

1. **즉시 API 제공업체에 로그인**
   - 해당 키 비활성화
   - 새 키 생성

2. **Git 히스토리 정리**
   ```bash
   # BFG Repo-Cleaner 사용 (권장)
   bfg --delete-files .env

   # 또는 git filter-branch 사용
   git filter-branch --tree-filter 'rm -f .env' HEAD
   ```

3. **팀에 알림**
   - 모든 환경에서 키 재설정
   - 영향 받은 시스템 점검

4. **자동화 추가 (선택사항)**
   - Pre-commit 훅으로 `.env` 파일 감지
   - GitHub Secrets Scanner 활성화

## 📝 검사 목록

배포 전 확인사항:

- [ ] `.env` 파일이 `.gitignore`에 있는가?
- [ ] `.env.example`에 실제 값이 없는가?
- [ ] 모든 필수 환경 변수가 Vercel에 설정되어 있는가?
- [ ] CRON_SECRET이 강력한 임의 값인가?
- [ ] 로컬 테스트에서 `npm test` 통과하는가?
- [ ] 자격증명 검증이 실패하지 않는가?
- [ ] 로그에 API 키가 노출되지 않는가?

## ⏰ 정기 유지보수

매분기마다 수행:

1. **API 키 로테이션**
   - 각 API별로 새 키 생성
   - 환경 변수 업데이트
   - 이전 키 비활성화

2. **권한 검토**
   - Vercel 팀 멤버 권한 확인
   - 불필요한 접근 권한 제거

3. **로그 감사**
   - 비정상 API 호출 확인
   - 실패한 인증 시도 검토

## 📞 문제 해결

### 환경 변수를 찾을 수 없음

```
Error: Missing required environment variable: GEMINI_API_KEY
```

**해결:**
1. `.env` 파일 확인 (로컬)
2. Vercel 환경 변수 확인 (프로덕션)
3. 변수 이름 정확히 일치하는지 확인
4. 재배포 (변수 변경 후)

### 인증 실패

```
Error: Unauthorized (401)
```

**해결:**
1. API 키 유효성 확인 (API 제공업체 대시보드)
2. API 가 활성화되었는지 확인
3. 사용 제한(quota) 확인
4. API 호출이 올바른 엔드포인트를 사용하는지 확인

### 로그에서 자격증명 노출

**해결:**
1. `maskSensitiveData()` 함수 확인
2. 모든 로그에 환경 변수 직접 전달 금지
3. 에러 객체를 `createSafeErrorMessage()`로 감싸기

## 참고 자료

- [Vercel 환경 변수 문서](https://vercel.com/docs/concepts/projects/environment-variables)
- [Node.js dotenv 라이브러리](https://github.com/motdotla/dotenv)
- [OWASP: 자격증명 관리](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Provided_Secrets.html)
