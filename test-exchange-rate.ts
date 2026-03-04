/**
 * Test file for exchange rate conversion.
 * 
 * Tests the CORRECT exchange rate: 1 ALL = 0.01039 EUR
 * 
 * Run with: npx ts-node test-exchange-rate.ts
 */

import { 
  EXCHANGE_RATE_ALL_TO_EUR, 
  convertALLtoEUR, 
  convertEURtoALL,
  formatConversion,
  getRawEURFromALL,
  getALLFromEUR
} from './lib/exchange-rate.ts';
import { formatPriceEUR } from './lib/pricing.ts';

// Test results tracking
let passedTests = 0;
let failedTests = 0;

function test(description: string, actual: number | string, expected: number | string): void {
  const actualStr = String(actual);
  const expectedStr = String(expected);
  
  if (actualStr === expectedStr) {
    console.log(`✓ PASS: ${description}`);
    console.log(`  Expected: ${expectedStr}, Got: ${actualStr}`);
    passedTests++;
  } else {
    console.log(`✗ FAIL: ${description}`);
    console.log(`  Expected: ${expectedStr}, Got: ${actualStr}`);
    failedTests++;
  }
}

function testClose(description: string, actual: number, expected: number, tolerance: number = 0.001): void {
  const diff = Math.abs(actual - expected);
  if (diff <= tolerance) {
    console.log(`✓ PASS: ${description}`);
    console.log(`  Expected: ${expected}, Got: ${actual} (diff: ${diff})`);
    passedTests++;
  } else {
    console.log(`✗ FAIL: ${description}`);
    console.log(`  Expected: ${expected}, Got: ${actual} (diff: ${diff})`);
    failedTests++;
  }
}

console.log('========================================');
console.log('EXCHANGE RATE CONVERSION TESTS');
console.log('========================================');
console.log('');
console.log(`Exchange Rate: 1 ALL = ${EXCHANGE_RATE_ALL_TO_EUR} EUR`);
console.log('');

// ============================================================================
// Test 1: 1 ALL -> 0.01 EUR
// Calculation: 1 * 0.01039 = 0.01039, rounds to 0.01
// ============================================================================
console.log('--- Test 1: 1 ALL -> 0.01 EUR ---');
const test1Result = convertALLtoEUR(1, true);
test('1 ALL converts to 0.01 EUR (rounded)', test1Result, 0.01);

// Raw value check
const test1Raw = getRawEURFromALL(1);
testClose('Raw 1 ALL = 0.01039 EUR', test1Raw, 0.01039);

console.log('');

// ============================================================================
// Test 2: 100 ALL -> 1.04 EUR
// Calculation: 100 * 0.01039 = 1.039, rounds to 1.04
// ============================================================================
console.log('--- Test 2: 100 ALL -> 1.04 EUR ---');
const test2Result = convertALLtoEUR(100, true);
test('100 ALL converts to 1.04 EUR (rounded)', test2Result, 1.04);

// Raw value check
const test2Raw = getRawEURFromALL(100);
testClose('Raw 100 ALL = 1.039 EUR', test2Raw, 1.039);

console.log('');

// ============================================================================
// Test 3: 1,000 ALL -> 10.39 EUR
// Calculation: 1000 * 0.01039 = 10.39
// ============================================================================
console.log('--- Test 3: 1,000 ALL -> 10.39 EUR ---');
const test3Result = convertALLtoEUR(1000, true);
test('1,000 ALL converts to 10.39 EUR', test3Result, 10.39);

// Raw value check
const test3Raw = getRawEURFromALL(1000);
testClose('Raw 1,000 ALL = 10.39 EUR', test3Raw, 10.39);

console.log('');

// ============================================================================
// Test 4: 9,999 ALL -> 103.89 EUR
// Calculation: 9999 * 0.01039 = 103.88961, rounds to 103.89
// ============================================================================
console.log('--- Test 4: 9,999 ALL -> 103.89 EUR ---');
const test4Result = convertALLtoEUR(9999, true);
test('9,999 ALL converts to 103.89 EUR (rounded)', test4Result, 103.89);

// Raw value check
const test4Raw = getRawEURFromALL(9999);
testClose('Raw 9,999 ALL = 103.88961 EUR', test4Raw, 103.88961);

console.log('');

// ============================================================================
// Test 5: 12,345 ALL -> 128.26 EUR
// Calculation: 12345 * 0.01039 = 128.26455, rounds to 128.26
// ============================================================================
console.log('--- Test 5: 12,345 ALL -> 128.26 EUR ---');
const test5Result = convertALLtoEUR(12345, true);
test('12,345 ALL converts to 128.26 EUR (rounded)', test5Result, 128.26);

// Raw value check - use close comparison due to floating point
const test5Raw = getRawEURFromALL(12345);
testClose('Raw 12,345 ALL ≈ 128.26 EUR', test5Raw, 128.26, 0.01);

console.log('');

// ============================================================================
// Test EUR -> ALL conversion
// ============================================================================
console.log('--- EUR -> ALL Conversion Tests ---');

// 1 EUR -> ~96 ALL (1 / 0.01039 = 96.247, rounds to 96)
const testEur1 = convertEURtoALL(1);
test('1 EUR converts to 96 ALL (rounded)', testEur1, 96);

// 10 EUR -> ~962 ALL (10 / 0.01039 = 962.47, rounds to 962)
const testEur10 = convertEURtoALL(10);
test('10 EUR converts to 962 ALL (rounded)', testEur10, 962);

// 100 EUR -> ~9,624 ALL
const testEur100 = convertEURtoALL(100);
test('100 EUR converts to 9625 ALL (rounded)', testEur100, 9625);

console.log('');

// ============================================================================
// Test formatting (now input is in ALL)
// ============================================================================
console.log('--- Formatting Tests ---');

// formatPriceEUR now takes ALL as input and converts to EUR
// 1 ALL -> 0.01 EUR
const formatted1 = formatPriceEUR(1);
test('formatPriceEUR(1 ALL) = "0.01 €"', formatted1, '0.01 €');

// 100 ALL -> 1.04 EUR
const formatted2 = formatPriceEUR(100);
test('formatPriceEUR(100 ALL) = "1.04 €"', formatted2, '1.04 €');

// 10,000 ALL -> 103.90 EUR
const formatted3 = formatPriceEUR(10000);
test('formatPriceEUR(10000 ALL) = "103.90 €"', formatted3, '103.90 €');

console.log('');

// ============================================================================
// Test formatConversion
// ============================================================================
console.log('--- formatConversion Tests ---');

const conv1 = formatConversion(100, 'ALL');
test('formatConversion(100, "ALL")', conv1, '100 ALL = 1.04 EUR');

const conv2 = formatConversion(10, 'EUR');
test('formatConversion(10, "EUR")', conv2, '10 EUR = 962 ALL');

console.log('');

// ============================================================================
// Test getALLFromEUR (new function)
// ============================================================================
console.log('--- getALLFromEUR Tests ---');

const all1 = getALLFromEUR(1);
test('getALLFromEUR(1) = 96', all1, 96);

const all2 = getALLFromEUR(10.39);
test('getALLFromEUR(10.39) = 1000', all2, 1000);

const all3 = getALLFromEUR(128.29);
test('getALLFromEUR(128.29) = 12347', all3, 12347);

console.log('');

// ============================================================================
// Summary
// ============================================================================
console.log('========================================');
console.log('TEST SUMMARY');
console.log('========================================');
console.log(`Passed: ${passedTests}`);
console.log(`Failed: ${failedTests}`);
console.log(`Total:  ${passedTests + failedTests}`);

if (failedTests > 0) {
  console.log('');
  console.log('⚠️  SOME TESTS FAILED!');
  process.exit(1);
} else {
  console.log('');
  console.log('✅ ALL TESTS PASSED!');
  process.exit(0);
}
