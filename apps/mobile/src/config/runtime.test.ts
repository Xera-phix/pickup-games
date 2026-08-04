import { getRuntimeConfig } from './runtime';

function getThrownError(callback: () => unknown) {
  try {
    callback();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    return error as Error;
  }

  throw new Error('Expected runtime configuration parsing to fail.');
}

describe('getRuntimeConfig', () => {
  it('selects demo mode when it is explicitly configured', () => {
    expect(getRuntimeConfig({ EXPO_PUBLIC_APP_ENV: 'demo' })).toEqual({ mode: 'demo' });
  });

  it('rejects a missing app mode instead of falling back to demo', () => {
    expect(() => getRuntimeConfig({})).toThrow(/EXPO_PUBLIC_APP_ENV/);
  });

  it('requires an API URL in development mode', () => {
    expect(() => getRuntimeConfig({ EXPO_PUBLIC_APP_ENV: 'development' })).toThrow(/EXPO_PUBLIC_API_URL/);
  });

  it('allows an HTTP API URL in development mode', () => {
    expect(
      getRuntimeConfig({
        EXPO_PUBLIC_APP_ENV: 'development',
        EXPO_PUBLIC_API_URL: '  http://localhost:8080/  ',
      }),
    ).toEqual({ mode: 'development', apiUrl: 'http://localhost:8080/' });
  });

  it('requires API and Supabase configuration in production mode', () => {
    const error = getThrownError(() => getRuntimeConfig({ EXPO_PUBLIC_APP_ENV: 'production' }));

    expect(error.message).toContain('EXPO_PUBLIC_API_URL');
    expect(error.message).toContain('EXPO_PUBLIC_SUPABASE_URL');
    expect(error.message).toContain('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  });

  it('rejects a non-HTTPS production API URL without exposing configuration values', () => {
    const secret = 'do-not-print-this-anon-key';
    const error = getThrownError(() =>
      getRuntimeConfig({
        EXPO_PUBLIC_APP_ENV: 'production',
        EXPO_PUBLIC_API_URL: 'http://api.example.test',
        EXPO_PUBLIC_SUPABASE_URL: 'https://project.example.test',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: secret,
      }),
    );

    expect(error.message).toMatch(/HTTPS/);
    expect(error.message).not.toContain(secret);
  });

  it('rejects an insecure or malformed production Supabase URL', () => {
    const baseEnvironment = {
      EXPO_PUBLIC_APP_ENV: 'production',
      EXPO_PUBLIC_API_URL: 'https://api.example.test',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'publishable-anon-key',
    };

    expect(() => getRuntimeConfig({
      ...baseEnvironment,
      EXPO_PUBLIC_SUPABASE_URL: 'http://project.example.test',
    })).toThrow(/EXPO_PUBLIC_SUPABASE_URL must use HTTPS/);
    expect(() => getRuntimeConfig({
      ...baseEnvironment,
      EXPO_PUBLIC_SUPABASE_URL: 'not a URL',
    })).toThrow(/EXPO_PUBLIC_SUPABASE_URL must be a valid HTTPS URL/);
  });

  it('returns complete production configuration for an HTTPS API', () => {
    expect(
      getRuntimeConfig({
        EXPO_PUBLIC_APP_ENV: 'production',
        EXPO_PUBLIC_API_URL: 'https://api.example.test',
        EXPO_PUBLIC_SUPABASE_URL: 'https://project.example.test',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'publishable-anon-key',
      }),
    ).toEqual({
      mode: 'production',
      apiUrl: 'https://api.example.test',
      supabaseUrl: 'https://project.example.test',
      supabaseAnonKey: 'publishable-anon-key',
    });
  });

  it('rejects unknown modes without exposing configuration values', () => {
    const secret = 'do-not-print-this-anon-key';
    const error = getThrownError(() =>
      getRuntimeConfig({
        EXPO_PUBLIC_APP_ENV: 'staging',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: secret,
      }),
    );

    expect(error.message).toMatch(/demo, development, or production/);
    expect(error.message).not.toContain(secret);
  });
});