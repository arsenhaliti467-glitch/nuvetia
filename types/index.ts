// Re-export all types from supabase.ts for easier imports
export * from './supabase';

// Currency types for dual-currency pricing system
export type Currency = 'EUR' | 'ALL';

export interface DualPrice {
  eur: number;
  all: number;
  eurFormatted: string;
  allFormatted: string;
}
