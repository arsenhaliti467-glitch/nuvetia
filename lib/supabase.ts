import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

// Environment variables for Supabase configuration
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Validate environment variables
if (!supabaseUrl) {
  throw new Error('Missing VITE_SUPABASE_URL environment variable');
}

if (!supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_ANON_KEY environment variable');
}

// Create and export the Supabase client
export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storage: window.localStorage,
  },
  global: {
    headers: {
      'x-application-name': 'b2b-nuvetia',
    },
  },
});

// Export URL and anon key for convenience
export { supabaseUrl, supabaseAnonKey };

// Helper function to create a Supabase client with custom options
export const createSupabaseClient = (
  accessToken?: string
): SupabaseClient => {
  const options = {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      storage: window.localStorage,
    },
    global: {
      headers: {
        'x-application-name': 'b2b-nuvetia',
      },
    },
  };

  if (accessToken) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      ...options,
      global: {
        ...options.global,
        headers: {
          ...options.global.headers,
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });
  }
  return supabase;
};

// Auth helper functions
export const auth = {
  // Sign up a new user
  signUp: async (email: string, password: string, userData?: Record<string, unknown>) => {
    return supabase.auth.signUp({
      email,
      password,
      options: {
        data: userData,
      },
    });
  },

  // Sign in with email and password
  signInWithPassword: async (email: string, password: string) => {
    return supabase.auth.signInWithPassword({
      email,
      password,
    });
  },

  // Sign in with OAuth (Google, GitHub, etc.)
  signInWithOAuth: async (provider: 'google' | 'github' | 'discord', options?: {
    redirectTo?: string;
    scopes?: string;
  }) => {
    return supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: options?.redirectTo || window.location.origin,
        scopes: options?.scopes,
      },
    });
  },

  // Sign out
  signOut: async () => {
    return supabase.auth.signOut();
  },

  // Get current session
  getSession: async () => {
    return supabase.auth.getSession();
  },

  // Get current user
  getUser: async () => {
    return supabase.auth.getUser();
  },

  // Listen to auth changes
  onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
    return supabase.auth.onAuthStateChange(callback);
  },

  // Reset password for email
  resetPassword: async (email: string) => {
    return supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  },

  // Update user
  updateUser: async (data: {
    email?: string;
    password?: string;
    data?: Record<string, unknown>;
  }) => {
    return supabase.auth.updateUser(data);
  },
};

// Database helper functions
export const db = {
  // Generic select query helper
  select: (table: string) => {
    return supabase.from(table).select();
  },

  // Generic insert query helper
  insert: (table: string, data: unknown | unknown[]) => {
    return supabase.from(table).insert(data);
  },

  // Generic update query helper
  update: (table: string, data: unknown) => {
    return supabase.from(table).update(data);
  },

  // Generic delete query helper
  remove: (table: string) => {
    return supabase.from(table).delete();
  },
};

export default supabase;
