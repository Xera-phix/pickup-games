import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SupabaseAuthClient = SupabaseClient;

export type SupabaseAuthConfig = {
  supabaseUrl: string;
  supabaseAnonKey: string;
};

export function createSupabaseAuthClient(config: SupabaseAuthConfig): SupabaseAuthClient {
  const supabaseUrl = config.supabaseUrl.trim();
  const supabaseAnonKey = config.supabaseAnonKey.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase URL and anon key are required to create a production auth client.');
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
}