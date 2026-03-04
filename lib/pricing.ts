// Centralized price formatting/parsing utilities for EUR/ALL display.
import { EXCHANGE_RATE_ALL_TO_EUR, convertALLtoEUR } from './exchange-rate';

// Use dot as decimal separator (US/UK format)
const EURO_NUMBER_FORMATTER = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const LEK_NUMBER_FORMATTER = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const CURRENCY_TOKEN_REGEX = /(EUR|ALL|LEK)/gi;
const CURRENCY_SYMBOL_REGEX = /[\u20AC\u00A3$L]/g;

function safeAmount(amount: number): number {
  return Number.isFinite(amount) ? amount : 0;
}

function parseFlexibleNumber(input: string): number {
  const compact = input.replace(/\u00A0/g, ' ').replace(/\s+/g, '').trim();
  if (!compact) return Number.NaN;

  const sign = compact.startsWith('-') ? '-' : '';
  const unsigned = compact.replace(/^[+-]/, '');
  const lastComma = unsigned.lastIndexOf(',');
  const lastDot = unsigned.lastIndexOf('.');
  const decimalIndex = Math.max(lastComma, lastDot);

  if (decimalIndex < 0) {
    return Number.parseFloat(`${sign}${unsigned.replace(/[.,]/g, '')}`);
  }

  const integerPart = unsigned.slice(0, decimalIndex).replace(/[.,]/g, '');
  const decimalPart = unsigned.slice(decimalIndex + 1).replace(/[.,]/g, '');
  return Number.parseFloat(`${sign}${integerPart}.${decimalPart}`);
}

function parseALLNumber(input: string): number {
  const compact = input.replace(/\u00A0/g, ' ').replace(/\s+/g, '').trim();
  if (!compact) return Number.NaN;

  // Expected ALL format is 13.805 or 13.805,50.
  if (compact.includes(',')) {
    return Number.parseFloat(compact.replace(/\./g, '').replace(',', '.'));
  }

  return Number.parseFloat(compact.replace(/\./g, ''));
}

/**
 * Formats an ALL amount as Euro price.
 * Input is in ALL (Lek), converts to EUR for display.
 * Example: 10.39 € (€ symbol after value, dot decimal separator)
 * 
 * Formula: EUR = ALL * 0.01039
 */
export function formatPriceEUR(amountInALL: number): string {
  const eurAmount = convertALLtoEUR(safeAmount(amountInALL), true);
  return `${EURO_NUMBER_FORMATTER.format(eurAmount)} \u20AC`;
}

/**
 * Formats an ALL amount as Albanian Lek (rounded integer).
 * Input is in ALL (Lek), just formats with L suffix.
 * Example: 13.805 L
 */
export function formatPriceALL(amount: number): string {
  return `${LEK_NUMBER_FORMATTER.format(Math.round(safeAmount(amount)))} L`;
}

/**
 * Formats Albanian Lek with configurable decimals.
 * Example: 13.805,50 L
 */
export function formatPriceALLWithDecimals(amount: number, decimals: number = 2): string {
  const normalizedDecimals = Math.min(Math.max(Math.trunc(decimals), 0), 6);
  const formatted = safeAmount(amount).toLocaleString('de-DE', {
    minimumFractionDigits: normalizedDecimals,
    maximumFractionDigits: normalizedDecimals,
  });
  return `${formatted} L`;
}

/**
 * Returns EUR and ALL formatted strings from ALL base amount.
 * Input is in ALL (Lek), converts to EUR for display.
 * 
 * Formula: EUR = ALL * 0.01039
 */
export function formatDualPrice(amountInALL: number, exchangeRate: number): {
  eur: string;
  all: string;
} {
  const allAmount = safeAmount(amountInALL);
  const eurAmount = convertALLtoEUR(allAmount, true);
  return {
    eur: formatPriceEUR(eurAmount),
    all: formatPriceALL(allAmount),
  };
}

/**
 * Returns EUR and ALL formatted strings from ALL base amount,
 * keeping decimals for ALL.
 * Input is in ALL (Lek).
 */
export function formatDualPriceWithDecimals(
  amountInALL: number,
  exchangeRate: number,
  allDecimals: number = 2
): {
  eur: string;
  all: string;
} {
  const allAmount = safeAmount(amountInALL);
  const eurAmount = convertALLtoEUR(allAmount, true);
  return {
    eur: formatPriceEUR(eurAmount),
    all: formatPriceALLWithDecimals(allAmount, allDecimals),
  };
}

/**
 * Parses formatted EUR/ALL strings back into numbers.
 */
export function parsePrice(value: string, currency: 'EUR' | 'ALL'): number {
  const cleaned = String(value)
    .replace(CURRENCY_TOKEN_REGEX, '')
    .replace(CURRENCY_SYMBOL_REGEX, '')
    .trim();

  const parsed = currency === 'ALL' ? parseALLNumber(cleaned) : parseFlexibleNumber(cleaned);

  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid price format: ${value}`);
  }

  return parsed;
}

/**
 * Formats a price based on selected currency.
 */
export function formatPrice(
  amount: number,
  currency: 'EUR' | 'ALL',
  decimals: number = 2
): string {
  if (currency === 'EUR') return formatPriceEUR(amount);
  return formatPriceALLWithDecimals(amount, decimals);
}

/**
 * Creates a dual-price structure using ALL base value.
 * Input is in ALL (Lek), converts to EUR for display.
 */
export function createDualPrice(
  allAmount: number,
  exchangeRate: number
): {
  eur: number;
  all: number;
  eurFormatted: string;
  allFormatted: string;
} {
  const safeAllAmount = safeAmount(allAmount);
  const eurAmount = convertALLtoEUR(safeAllAmount, true);

  return {
    eur: eurAmount,
    all: safeAllAmount,
    eurFormatted: formatPriceEUR(eurAmount),
    allFormatted: formatPriceALL(safeAllAmount),
  };
}
