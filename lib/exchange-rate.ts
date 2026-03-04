// Exchange rate service for EUR/ALL conversion.
// 
// CORRECTION APPLIED (2026-03-02):
// - Old (WRONG): FIXED_EUR_TO_ALL_RATE = 95, divide ALL by 95 to get EUR
// - New (CORRECT): EXCHANGE_RATE_ALL_TO_EUR = 0.01039, multiply ALL by 0.01039 to get EUR
// 
// Conversion formulas:
// - EUR = ALL * 0.01039
// - ALL = EUR / 0.01039 (rounded to nearest 1 Lek)

// ============================================================================
// NEW CORRECT CONSTANT - Single source of truth
// ============================================================================

/**
 * Correct exchange rate: 1 ALL = 0.01039 EUR
 * This is the ONLY rate that should be used for conversions.
 * 
 * Examples:
 * - 100 ALL * 0.01039 = 1.039 EUR → rounds to 1.04 EUR
 * - 1,000 ALL * 0.01039 = 10.39 EUR
 * - 12,345 ALL * 0.01039 = 128.29 EUR
 */
export const EXCHANGE_RATE_ALL_TO_EUR = 0.01039;

// ============================================================================
// DEPRECATED CONSTANT - Kept for backward compatibility and comparison logging
// ============================================================================

/**
 * @deprecated Use EXCHANGE_RATE_ALL_TO_EUR instead. 
 * This rate was WRONG: it divided by 95 instead of multiplying by 0.01039.
 * Kept only for logging comparison purposes.
 */
export const FIXED_EUR_TO_ALL_RATE = 95;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function roundTo(amount: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(amount * factor) / factor;
}

/**
 * Logs comparison between old (wrong) and new (correct) EUR values.
 * Only logs when difference >= 0.05 EUR.
 */
function logConversionDifference(allAmount: number, oldEur: number, newEur: number): void {
  const difference = Math.abs(newEur - oldEur);
  if (difference >= 0.05) {
    console.warn(
      `[EXCHANGE RATE] Price correction: ${allAmount} ALL\n` +
      `  Old (wrong): ${oldEur.toFixed(2)} EUR\n` +
      `  New (correct): ${newEur.toFixed(2)} EUR\n` +
      `  Difference: ${difference.toFixed(2)} EUR`
    );
  }
}

// ============================================================================
// MAIN CONVERSION FUNCTIONS
// ============================================================================

/**
 * Returns EUR -> ALL exchange rate.
 * 
 * @deprecated This returns the WRONG rate (95). Use getExchangeRateALLtoEUR instead.
 */
export async function getExchangeRate(): Promise<number> {
  return FIXED_EUR_TO_ALL_RATE;
}

/**
 * Returns the correct ALL -> EUR exchange rate.
 */
export async function getExchangeRateALLtoEUR(): Promise<number> {
  return EXCHANGE_RATE_ALL_TO_EUR;
}

/**
 * Converts ALL to EUR with correct rate.
 * 
 * Formula: EUR = ALL * 0.01039
 * Then rounds to 2 decimal places for display.
 * 
 * @param lek Amount in Albanian Lek
 * @param round Should the result be rounded for display? Default true
 * @returns EUR amount
 */
export function convertALLtoEUR(lek: number, round: boolean = true): number {
  const rawEur = lek * EXCHANGE_RATE_ALL_TO_EUR;
  
  // Calculate old (wrong) value for comparison logging
  const oldEur = lek / FIXED_EUR_TO_ALL_RATE;
  logConversionDifference(lek, oldEur, rawEur);
  
  return round ? roundTo(rawEur, 2) : rawEur;
}

/**
 * Converts EUR to ALL with correct rate.
 * 
 * Formula: ALL = EUR / 0.01039
 * Rounds to nearest 1 Lek.
 * 
 * @param euros Amount in Euro
 * @returns ALL amount (rounded to nearest integer)
 */
export function convertEURtoALL(euros: number): number {
  return Math.round(euros / EXCHANGE_RATE_ALL_TO_EUR);
}

/**
 * Converts EUR to ALL with caller-provided rate.
 * 
 * @deprecated Use convertEURtoALL without rate parameter instead.
 */
export function convertEURtoALLWithRate(euros: number, rate: number): number {
  return euros * rate;
}

/**
 * Converts ALL to EUR with caller-provided rate.
 * 
 * @deprecated Use convertALLtoEUR without rate parameter instead.
 */
export function convertALLtoEURWithRate(lek: number, rate: number): number {
  return lek / rate;
}

// ============================================================================
// BACKWARD COMPATIBILITY FUNCTIONS
// ============================================================================

/**
 * Kept for backwards compatibility with older API usage.
 */
export function clearExchangeRateCache(): void {
  // No-op: fixed rate, no cache.
}

/**
 * Kept for backwards compatibility with older API usage.
 * 
 * @deprecated Returns wrong rate. Use getExchangeRateALLtoEUR instead.
 */
export async function refreshExchangeRate(): Promise<number> {
  return FIXED_EUR_TO_ALL_RATE;
}

/**
 * Synchronous converters using correct rate.
 */
export function convertEURtoALLSync(euros: number): number {
  return convertEURtoALL(euros);
}

export function convertALLtoEURSync(lek: number): number {
  return convertALLtoEUR(lek, false); // Returns non-rounded for internal calculations
}

/**
 * Backwards-compatible aliases.
 * 
 * @deprecated Use convertALLtoEUR and convertEURtoALL instead.
 */
export function convertAllToEur(allAmount: number): number {
  return convertALLtoEUR(allAmount, true);
}

export function convertEurToAll(eurAmount: number): number {
  return convertEURtoALL(eurAmount);
}

/**
 * Formats a conversion for display.
 */
export function formatConversion(amount: number, fromCurrency: 'EUR' | 'ALL'): string {
  if (fromCurrency === 'ALL') {
    const eur = convertALLtoEUR(amount, true);
    return `${amount} ALL = ${eur.toFixed(2)} EUR`;
  }

  const all = convertEURtoALL(amount);
  return `${amount} EUR = ${all} ALL`;
}

// ============================================================================
// INTERNAL VALUE GETTERS (for calculations without rounding drift)
// ============================================================================

/**
 * Gets the raw (non-rounded) EUR value from ALL.
 * Use this for internal calculations to avoid rounding drift.
 * 
 * @param lek Amount in Albanian Lek
 * @returns Raw EUR amount (not rounded)
 */
export function getRawEURFromALL(lek: number): number {
  return lek * EXCHANGE_RATE_ALL_TO_EUR;
}

/**
 * Gets the ALL value from EUR (rounded to nearest 1 Lek).
 * 
 * @param euros Amount in Euro
 * @returns ALL amount (rounded to nearest integer)
 */
export function getALLFromEUR(euros: number): number {
  return Math.round(euros / EXCHANGE_RATE_ALL_TO_EUR);
}
