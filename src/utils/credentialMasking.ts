/**
 * Credential Masking Utility
 *
 * Masks sensitive information (API keys, tokens, credentials) in logs and error messages.
 * Prevents accidental exposure of secrets while preserving useful debug information.
 */

/**
 * Pattern to detect API keys and credentials
 * Matches common formats like "sk_*", "api_*", URLs with tokens, etc.
 */
const CREDENTIAL_PATTERNS = [
  // API key formats
  /sk_[a-zA-Z0-9]+/g,
  /api_[a-zA-Z0-9]+/g,
  /key_[a-zA-Z0-9]+/g,
  /token_[a-zA-Z0-9]+/g,
  /naver_[a-zA-Z0-9_]+/g,

  // Bearer tokens
  /Bearer\s+[a-zA-Z0-9\-_.~+/]+=*/gi,

  // Basic auth
  /Basic\s+[a-zA-Z0-9+/=]+/gi,

  // URLs with credentials (user:pass@host)
  /https?:\/\/[^:]+:[^@]+@/gi,

  // Long strings that look like keys/tokens (32+ alphanumeric chars)
  /[a-zA-Z0-9]{32,}/g,
];

/**
 * Sensitive key names that should be masked
 */
const SENSITIVE_KEY_NAMES = [
  'apiKey',
  'api_key',
  'KAKAO_TALK_API_KEY',
  'GEMINI_API_KEY',
  'NEWS_API_KEY',
  'NAVER_CLIENT_ID',
  'NAVER_CLIENT_SECRET',
  'SUPABASE_KEY',
  'SUPABASE_URL',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'password',
  'secret',
  'privateKey',
  'private_key',
  'supabaseKey',
  'supabaseUrl',
  'kakaoTalkApiKey',
  'geminiApiKey',
  'newsApiKey',
  'naverClientId',
  'naverClientSecret',
];

/**
 * Check if a string looks like a credential (long alphanumeric or special patterns)
 */
function isCredentialLike(value: string): boolean {
  if (typeof value !== 'string') return false;

  // Check if it matches credential patterns
  for (const pattern of CREDENTIAL_PATTERNS) {
    pattern.lastIndex = 0; // Reset regex state
    if (pattern.test(value)) {
      return true;
    }
  }

  return false;
}

/**
 * Mask a single credential value
 * Shows first 4 characters (if available) + "****"
 */
function maskCredential(value: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    return '****';
  }

  if (value.length <= 4) {
    return '****';
  }

  return `${value.substring(0, 4)}****`;
}

/**
 * Mask all sensitive data in an object
 */
export function maskSensitiveObject(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj !== 'object') {
    if (typeof obj === 'string' && isCredentialLike(obj)) {
      return maskCredential(obj);
    }
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => maskSensitiveObject(item));
  }

  const masked: any = {};

  for (const [key, value] of Object.entries(obj)) {
    // Check if key name is sensitive
    if (SENSITIVE_KEY_NAMES.some(sensitiveKey => key.toLowerCase().includes(sensitiveKey.toLowerCase()))) {
      masked[key] = maskCredential(String(value));
    } else if (typeof value === 'string' && isCredentialLike(value)) {
      // Check if value looks like a credential
      masked[key] = maskCredential(value);
    } else if (typeof value === 'object') {
      // Recursively mask nested objects
      masked[key] = maskSensitiveObject(value);
    } else {
      masked[key] = value;
    }
  }

  return masked;
}

/**
 * Mask sensitive values in a string
 * Replaces API keys, tokens, etc. with masked versions
 */
export function maskSensitiveString(text: string): string {
  if (typeof text !== 'string') {
    return String(text);
  }

  let masked = text;

  // Mask URL credentials first (before other patterns)
  masked = masked.replace(/https?:\/\/[^:]+:[^@]+@/g, 'https://****:****@');

  // Mask Authorization headers (more specific before more general)
  masked = masked.replace(/Authorization:\s*Bearer\s+[^\s,}"'\n]+/gi, 'Authorization: Bearer ****');
  masked = masked.replace(/Authorization:\s*[^\s,}"'\n]+/gi, 'Authorization: ****');

  // Mask environment variable patterns
  masked = masked.replace(/KAKAO_TALK_API_KEY\s*=\s*\S+/g, 'KAKAO_TALK_API_KEY=****');
  masked = masked.replace(/GEMINI_API_KEY\s*=\s*\S+/g, 'GEMINI_API_KEY=****');
  masked = masked.replace(/NEWS_API_KEY\s*=\s*\S+/g, 'NEWS_API_KEY=****');
  masked = masked.replace(/NAVER_CLIENT_ID\s*=\s*\S+/g, 'NAVER_CLIENT_ID=****');
  masked = masked.replace(/NAVER_CLIENT_SECRET\s*=\s*\S+/g, 'NAVER_CLIENT_SECRET=****');
  masked = masked.replace(/SUPABASE_KEY\s*=\s*\S+/g, 'SUPABASE_KEY=****');
  masked = masked.replace(/SUPABASE_URL\s*=\s*\S+/g, 'SUPABASE_URL=****');

  // Mask credential patterns (sk_*, api_*, naver_*, etc.)
  masked = masked.replace(/sk_[a-zA-Z0-9_\-]+/g, (match) => maskCredential(match));
  masked = masked.replace(/api_[a-zA-Z0-9_\-]+/g, (match) => maskCredential(match));
  masked = masked.replace(/key_[a-zA-Z0-9_\-]+/g, (match) => maskCredential(match));
  masked = masked.replace(/token_[a-zA-Z0-9_\-]+/g, (match) => maskCredential(match));
  masked = masked.replace(/naver_[a-zA-Z0-9_\-]+/g, (match) => maskCredential(match));

  // Mask JWT tokens (look for eyJ patterns which are base64 encoded JSON)
  masked = masked.replace(/eyJ[a-zA-Z0-9_\-\.]+/g, (match) => maskCredential(match));

  // Mask long base64-like strings (32+ characters)
  masked = masked.replace(/[A-Za-z0-9+/]{32,}={0,2}/g, (match) => {
    // Only mask if it looks like a real credential (not a regular word)
    if (match.length > 32 && !match.includes('.com') && !match.includes('.org')) {
      return maskCredential(match);
    }
    return match;
  });

  return masked;
}

/**
 * Create a safe error message with credentials masked
 */
export function createSafeErrorMessage(error: Error | unknown): string {
  let message = '';

  if (error instanceof Error) {
    message = error.message;
    // Include stack trace only in debug mode (not by default)
  } else {
    message = String(error);
  }

  return maskSensitiveString(message);
}

/**
 * Check if a log message or context contains exposed credentials
 * Returns the found credentials (masked) for debugging purposes
 */
export function findExposedCredentials(text: string): string[] {
  const found: string[] = [];

  for (const pattern of CREDENTIAL_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(text)) !== null) {
      found.push(`Found: ${maskCredential(match[0])}`);
    }
  }

  return found;
}

/**
 * Audit context object for exposed credentials
 */
export function auditContextForCredentials(context: Record<string, unknown>): {
  safe: boolean;
  exposedFields: string[];
  maskedContext: Record<string, unknown>;
} {
  const exposedFields: string[] = [];
  const maskedContext = maskSensitiveObject(context);

  for (const [key, value] of Object.entries(context)) {
    const stringValue = String(value);

    if (SENSITIVE_KEY_NAMES.some(sensitiveKey => key.toLowerCase().includes(sensitiveKey.toLowerCase()))) {
      exposedFields.push(key);
    } else if (isCredentialLike(stringValue)) {
      exposedFields.push(key);
    }
  }

  return {
    safe: exposedFields.length === 0,
    exposedFields,
    maskedContext,
  };
}
