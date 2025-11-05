import 'dotenv/config';

/**
 * Environment Configuration
 *
 * Safely loads and validates all required environment variables.
 * Fails fast on startup if required keys are missing.
 */

export interface EnvironmentConfig {
  kakaoTalkApiKey: string;
  geminiApiKey: string;
  newsApiKey?: string;
  vercelEnv: 'development' | 'production' | 'preview';
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  supabaseEnabled: boolean;
  supabaseUrl?: string;
  supabaseKey?: string;
}

/**
 * Load and validate environment configuration
 * Throws error if required variables are missing
 */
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

  if (supabaseEnabled && !process.env.SUPABASE_KEY) {
    throw new Error(
      'SUPABASE_KEY is required when SUPABASE_ENABLED=true. ' +
        'Please set SUPABASE_KEY in .env file.'
    );
  }

  return {
    kakaoTalkApiKey: process.env.KAKAO_TALK_API_KEY!,
    geminiApiKey: process.env.GEMINI_API_KEY!,
    newsApiKey: process.env.NEWS_API_KEY,
    vercelEnv: (process.env.VERCEL_ENV as 'development' | 'production' | 'preview') ||
      'production',
    logLevel: (process.env.LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error') || 'info',
    supabaseEnabled,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseKey: process.env.SUPABASE_KEY,
  };
}

// Global configuration instance
let envConfig: EnvironmentConfig | null = null;

/**
 * Get the global environment configuration
 * Lazy loads on first access
 */
export function getEnvConfig(): EnvironmentConfig {
  if (!envConfig) {
    envConfig = loadEnvConfig();
  }
  return envConfig;
}

/**
 * Reset configuration (useful for testing)
 */
export function resetEnvConfig(): void {
  envConfig = null;
}
