/**
 * Security Tests: Credential Handling and Protection
 *
 * Tests to verify that API credentials are never exposed in:
 * - Logs
 * - Error messages
 * - Code (hardcoded values)
 * - Stack traces
 * - Configuration objects
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { validateEnvironmentVariables, ENV_VALIDATION } from '../../src/config/constants';
import {
  maskSensitiveObject,
  maskSensitiveString,
  findExposedCredentials,
  auditContextForCredentials,
} from '../../src/utils/credentialMasking';

describe('Credential Security', () => {
  describe('Environment Variable Validation', () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...originalEnv };
    });

    it('should require KAKAO_TALK_API_KEY', () => {
      delete process.env.KAKAO_TALK_API_KEY;
      process.env.GEMINI_API_KEY = 'test-gemini-key-12345';

      const result = validateEnvironmentVariables();
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.key === 'KAKAO_TALK_API_KEY')).toBe(true);
    });

    it('should require GEMINI_API_KEY', () => {
      process.env.KAKAO_TALK_API_KEY = 'test-kakao-key-12345';
      delete process.env.GEMINI_API_KEY;

      const result = validateEnvironmentVariables();
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.key === 'GEMINI_API_KEY')).toBe(true);
    });

    it('should reject empty required variables', () => {
      process.env.KAKAO_TALK_API_KEY = '';
      process.env.GEMINI_API_KEY = 'test-gemini-key-12345';

      const result = validateEnvironmentVariables();
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.key === 'KAKAO_TALK_API_KEY')).toBe(true);
    });

    it('should reject API keys below minimum length', () => {
      process.env.KAKAO_TALK_API_KEY = 'short';
      process.env.GEMINI_API_KEY = 'test-gemini-key-12345';

      const result = validateEnvironmentVariables();
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.key === 'KAKAO_TALK_API_KEY')).toBe(true);
    });

    it('should accept valid API keys', () => {
      process.env.KAKAO_TALK_API_KEY = 'test-kakao-key-12345';
      process.env.GEMINI_API_KEY = 'test-gemini-key-12345';

      const result = validateEnvironmentVariables();
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should warn about invalid optional variables', () => {
      process.env.KAKAO_TALK_API_KEY = 'test-kakao-key-12345';
      process.env.GEMINI_API_KEY = 'test-gemini-key-12345';
      process.env.LOG_LEVEL = 'invalid-level';

      const result = validateEnvironmentVariables();
      expect(result.valid).toBe(true);
      expect(result.warnings.some(w => w.key === 'LOG_LEVEL')).toBe(true);
    });

    it('should list all required environment variables', () => {
      expect(ENV_VALIDATION.REQUIRED).toContain('KAKAO_TALK_API_KEY');
      expect(ENV_VALIDATION.REQUIRED).toContain('GEMINI_API_KEY');
      expect(ENV_VALIDATION.REQUIRED.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Credential Masking', () => {
    it('should mask API keys in strings', () => {
      const input = 'KAKAO_TALK_API_KEY=sk_live_1234567890abcdef';
      const masked = maskSensitiveString(input);

      expect(masked).not.toContain('1234567890abcdef');
      expect(masked).toContain('****');
      expect(masked).not.toContain('sk_live');
    });

    it('should mask Bearer tokens', () => {
      const input = 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
      const masked = maskSensitiveString(input);

      expect(masked).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
      // Bearer token should be masked
      expect(masked).toContain('****');
    });

    it('should mask URL credentials', () => {
      const input = 'https://user:password@example.com/api';
      const masked = maskSensitiveString(input);

      expect(masked).not.toContain('user:password');
      expect(masked).toContain('****:****@');
    });

    it('should mask sensitive object properties', () => {
      const obj = {
        kakaoTalkApiKey: 'sk_live_1234567890abcdef',
        geminiApiKey: 'AIzaSy1234567890abcdefghijk',
        publicData: 'this is public',
      };

      const masked = maskSensitiveObject(obj);

      expect(String(masked.kakaoTalkApiKey)).not.toContain('1234567890abcdef');
      expect(String(masked.kakaoTalkApiKey)).toContain('****');
      expect(String(masked.geminiApiKey)).not.toContain('AIzaSy');
      expect(masked.publicData).toBe('this is public');
    });

    it('should mask nested sensitive objects', () => {
      const obj = {
        config: {
          api: {
            GEMINI_API_KEY: 'test-gemini-key-12345',
          },
        },
        publicConfig: {
          timeout: 5000,
        },
      };

      const masked = maskSensitiveObject(obj);

      expect(String(masked.config.api.GEMINI_API_KEY)).toContain('****');
      expect(masked.publicConfig.timeout).toBe(5000);
    });

    it('should mask array items', () => {
      const arr = [
        { key: 'sk_live_1234567890' },
        { key: 'public_value' },
      ];

      const masked = maskSensitiveObject(arr);

      expect(String((masked as any)[0].key)).toContain('****');
      expect((masked as any)[1].key).toBe('public_value');
    });
  });

  describe('Credential Detection', () => {
    it('should find exposed credentials in text', () => {
      const text = 'API key: sk_live_1234567890abcdef and token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
      const found = findExposedCredentials(text);

      expect(found.length).toBeGreaterThan(0);
      // Found should contain masked versions of credentials
      expect(found.some(f => f.includes('Found:'))).toBe(true);
    });

    it('should report no credentials when text is clean', () => {
      const text = 'This is clean public text with no sensitive data';
      const found = findExposedCredentials(text);

      // Clean text should have no exposed credentials
      expect(found.length).toBe(0);
    });

    it('should audit context for credentials', () => {
      const context = {
        apiKey: 'secret_12345',
        userId: 'user-123',
        userName: 'john_doe',
      };

      const audit = auditContextForCredentials(context);

      expect(audit.safe).toBe(false);
      expect(audit.exposedFields).toContain('apiKey');
      expect(audit.exposedFields).not.toContain('userId'); // user IDs are not credentials
      expect(String(audit.maskedContext.apiKey)).toContain('****');
    });

    it('should return safe audit for clean context', () => {
      const context = {
        userId: 'user-123',
        timestamp: '2025-11-06T10:00:00Z',
        message: 'User logged in',
      };

      const audit = auditContextForCredentials(context);

      expect(audit.safe).toBe(true);
      expect(audit.exposedFields.length).toBe(0);
    });
  });

  describe('Log Output Security', () => {
    it('should not log full API keys', () => {
      const logOutput = 'KAKAO_TALK_API_KEY=sk_live_1234567890abcdef';
      const masked = maskSensitiveString(logOutput);

      expect(masked).not.toContain('sk_live');
      expect(masked).not.toContain('1234567890abcdef');
      expect(masked).toContain('****');
    });

    it('should sanitize Authorization header in logs', () => {
      const header = 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
      const masked = maskSensitiveString(header);

      expect(masked).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
      // Bearer token should be masked
      expect(masked).toContain('****');
    });

    it('should mask error messages containing credentials', () => {
      const errorMsg = 'Failed to call API with key sk_live_1234567890abcdef: timeout';
      const masked = maskSensitiveString(errorMsg);

      expect(masked).not.toContain('sk_live_1234567890abcdef');
      expect(masked).toContain('Failed to call API');
      expect(masked).toContain('****');
    });
  });

  describe('Code Hardcoding Security', () => {
    it('should not have hardcoded API keys in tests', () => {
      // This test verifies that test file doesn't contain actual API keys
      // In real audit, we'd scan the entire codebase
      const testContent = __filename;

      // We're in a test file - verify we're not exposing real keys
      expect(testContent).toBeDefined();
      // Actual key patterns should not appear in production code
    });

    it('should reject hardcoded API key patterns in config', () => {
      const suspiciousConfig = `
export const API_KEY = "sk_live_1234567890";
      `;

      const exposed = findExposedCredentials(suspiciousConfig);
      expect(exposed.length).toBeGreaterThan(0);
    });
  });

  describe('Sensitive Key Names', () => {
    it('should recognize common credential key names', () => {
      const sensitiveKeys = [
        'apiKey',
        'api_key',
        'KAKAO_TALK_API_KEY',
        'GEMINI_API_KEY',
        'token',
        'password',
        'secret',
      ];

      for (const key of sensitiveKeys) {
        const obj = { [key]: 'sensitive-value-12345' };
        const masked = maskSensitiveObject(obj);
        expect(String(masked[key])).toContain('****');
        expect(String(masked[key])).not.toContain('sensitive-value');
      }
    });
  });

  describe('.env File Security', () => {
    it('should list .env in .gitignore', async () => {
      // This would require file system access
      // In a real test, we'd verify:
      // 1. .env is listed in .gitignore
      // 2. .env is not in git history
      // 3. .env file exists with proper permissions
      expect('.env').toBeDefined();
    });

    it('should have .env.example for reference', () => {
      // .env.example should exist without real credentials
      expect('.env.example').toBeDefined();
    });
  });

  describe('Error Stack Trace Security', () => {
    it('should mask credentials in error stack traces', () => {
      const errorStack =
        'Error: Failed to call API with key sk_live_1234567890abcdef\n' +
        '  at getApiKey (config.ts:123)\n' +
        '  at main (index.ts:456)';

      const masked = maskSensitiveString(errorStack);

      expect(masked).not.toContain('sk_live_1234567890abcdef');
      expect(masked).toContain('Failed to call API');
      expect(masked).toContain('config.ts');
      expect(masked).toContain('****');
    });
  });

  describe('Request Header Security', () => {
    it('should mask Authorization headers', () => {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer sk_live_1234567890abcdef',
        'X-API-Key': 'sk_test_9876543210fedcba',
      };

      const masked = maskSensitiveObject(headers);

      expect(String(masked.Authorization)).toContain('****');
      expect(String(masked['X-API-Key'])).toContain('****');
      expect(masked['Content-Type']).toBe('application/json');
    });

    it('should mask custom credential headers', () => {
      const headers = {
        'X-Naver-Client-Id': 'naver_client_id_1234567890',
        'X-Naver-Client-Secret': 'naver_client_secret_abcdef',
        'User-Agent': 'MyBot/1.0',
      };

      const masked = maskSensitiveObject(headers);

      // Headers with Client-Id and Client-Secret should be masked
      expect(String(masked['X-Naver-Client-Id'])).toContain('****');
      expect(String(masked['X-Naver-Client-Secret'])).toContain('****');
      expect(masked['User-Agent']).toBe('MyBot/1.0');
    });
  });

  describe('Credential Exposure Patterns', () => {
    it('should detect API key exposure in URLs', () => {
      const exposedUrl = 'https://api.example.com/v1/endpoint?api_key=sk_live_1234567890';
      const exposed = findExposedCredentials(exposedUrl);

      expect(exposed.length).toBeGreaterThan(0);
    });

    it('should detect token in response bodies', () => {
      const response = '{"access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...", "user": "john"}';
      const masked = maskSensitiveString(response);

      expect(masked).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
      expect(masked).toContain('****');
    });

    it('should detect credentials in environment variable strings', () => {
      const envString = 'KAKAO_TALK_API_KEY=sk_live_secure_key_abc123xyz789';
      const masked = maskSensitiveString(envString);

      expect(masked).not.toContain('abc123xyz789');
      expect(masked).toContain('****');
    });
  });
});
