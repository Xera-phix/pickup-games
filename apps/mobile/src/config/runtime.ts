export type RuntimeEnvironment = {
  readonly EXPO_PUBLIC_APP_ENV?: string;
  readonly EXPO_PUBLIC_API_URL?: string;
  readonly EXPO_PUBLIC_SUPABASE_URL?: string;
  readonly EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
};

export type RuntimeConfig =
  | { mode: 'demo' }
  | { mode: 'development'; apiUrl: string }
  | {
      mode: 'production';
      apiUrl: string;
      supabaseUrl: string;
      supabaseAnonKey: string;
    };

export class RuntimeConfigError extends Error {
  constructor(message: string) {
    super(`App configuration error: ${message}`);
    this.name = 'RuntimeConfigError';
  }
}

function trimmed(value: string | undefined) {
  return value?.trim() || undefined;
}

function requireHttpsUrl(value: string, variableName: string) {
  let protocol: string;
  try {
    protocol = new URL(value).protocol;
  } catch {
    throw new RuntimeConfigError(`${variableName} must be a valid HTTPS URL in production mode.`);
  }

  if (protocol !== 'https:') {
    throw new RuntimeConfigError(`${variableName} must use HTTPS in production mode.`);
  }

  return value;
}

function requireApiUrl(env: RuntimeEnvironment, mode: 'development' | 'production') {
  const apiUrl = trimmed(env.EXPO_PUBLIC_API_URL);
  if (!apiUrl) {
    throw new RuntimeConfigError(`EXPO_PUBLIC_API_URL is required in ${mode} mode.`);
  }

  if (mode === 'production') {
    return requireHttpsUrl(apiUrl, 'EXPO_PUBLIC_API_URL');
  }

  return apiUrl;
}

export function getRuntimeConfig(env: RuntimeEnvironment): RuntimeConfig {
  const mode = trimmed(env.EXPO_PUBLIC_APP_ENV);

  if (mode === 'demo') {
    return { mode };
  }

  if (mode === 'development') {
    return { mode, apiUrl: requireApiUrl(env, mode) };
  }

  if (mode === 'production') {
    const apiUrl = trimmed(env.EXPO_PUBLIC_API_URL);
    const supabaseUrl = trimmed(env.EXPO_PUBLIC_SUPABASE_URL);
    const supabaseAnonKey = trimmed(env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

    if (!apiUrl || !supabaseUrl || !supabaseAnonKey) {
      const missing = [
        !apiUrl && 'EXPO_PUBLIC_API_URL',
        !supabaseUrl && 'EXPO_PUBLIC_SUPABASE_URL',
        !supabaseAnonKey && 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
      ].filter((name): name is string => Boolean(name));
      throw new RuntimeConfigError(`Production mode requires ${missing.join(', ')}.`);
    }

    return {
      mode,
      apiUrl: requireApiUrl(env, mode),
      supabaseUrl: requireHttpsUrl(supabaseUrl, 'EXPO_PUBLIC_SUPABASE_URL'),
      supabaseAnonKey,
    };
  }

  throw new RuntimeConfigError('EXPO_PUBLIC_APP_ENV must be demo, development, or production.');
}

export function getBundledRuntimeConfig() {
  return getRuntimeConfig({
    EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  });
}