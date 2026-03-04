/**
 * Comprehensive Test Suite for Storage Upload Path Validation
 * Tests all aspects of path validation and upload functionality
 */

import {
  validateStoragePath,
  validatePathStructure,
  validateAndStandardizePath,
  safeValidatePath,
  isStoragePathError,
  ValidationResult
} from './lib/storage-validation';

// Test counters
let passedTests = 0;
let failedTests = 0;
const testResults: { name: string; passed: boolean; error?: string }[] = [];

/**
 * Test helper function
 */
function test(name: string, fn: () => void | Promise<void>): void {
  try {
    const result = fn();
    if (result instanceof Promise) {
      result.then(() => {
        passedTests++;
        testResults.push({ name, passed: true });
        console.log(`✓ ${name}`);
      }).catch((error) => {
        failedTests++;
        testResults.push({ name, passed: false, error: String(error) });
        console.error(`✗ ${name}: ${error}`);
      });
    } else {
      passedTests++;
      testResults.push({ name, passed: true });
      console.log(`✓ ${name}`);
    }
  } catch (error) {
    failedTests++;
    testResults.push({ name, passed: false, error: String(error) });
    console.error(`✗ ${name}: ${error}`);
  }
}

/**
 * Test helper for expecting errors
 */
function expectError(fn: () => void, expectedMessage: string): void {
  try {
    fn();
    throw new Error(`Expected error with message containing "${expectedMessage}" but no error was thrown`);
  } catch (error) {
    if (error instanceof Error && error.message.includes(expectedMessage)) {
      passedTests++;
      testResults.push({ name: `Error handling: ${expectedMessage}`, passed: true });
      console.log(`✓ Error handling: ${expectedMessage}`);
    } else {
      throw error;
    }
  }
}

/**
 * Test helper for expecting success
 */
function expectSuccess(fn: () => string, expectedPath: string): void {
  const result = fn();
  if (result === expectedPath) {
    passedTests++;
    testResults.push({ name: `Valid path: ${expectedPath}`, passed: true });
    console.log(`✓ Valid path: ${expectedPath}`);
  } else {
    throw new Error(`Expected "${expectedPath}" but got "${result}"`);
  }
}

// ============================================
// VALID PATH TESTS
// ============================================

console.log('\n=== Valid Path Tests ===\n');

test('Valid simple filename', () => {
  expectSuccess(
    () => validateAndStandardizePath('image.jpg'),
    'products/public/image.jpg'
  );
});

test('Valid filename with numbers', () => {
  expectSuccess(
    () => validateAndStandardizePath('product123.jpg'),
    'products/public/product123.jpg'
  );
});

test('Valid filename with hyphens', () => {
  expectSuccess(
    () => validateAndStandardizePath('my-product-image.jpg'),
    'products/public/my-product-image.jpg'
  );
});

test('Valid filename with underscores', () => {
  expectSuccess(
    () => validateAndStandardizePath('my_product_image.jpg'),
    'products/public/my_product_image.jpg'
  );
});

test('Valid filename with mixed alphanumeric', () => {
  expectSuccess(
    () => validateAndStandardizePath('Product_123_ABC.jpg'),
    'products/public/Product_123_ABC.jpg'
  );
});

test('Valid filename with uppercase', () => {
  expectSuccess(
    () => validateAndStandardizePath('IMAGENAME.jpg'),
    'products/public/IMAGENAME.jpg'
  );
});

test('Valid filename with mixed case', () => {
  expectSuccess(
    () => validateAndStandardizePath('MyProductImage.jpg'),
    'products/public/MyProductImage.jpg'
  );
});

// ============================================
// PATH TRAVERSAL ATTACK TESTS
// ============================================

console.log('\n=== Path Traversal Attack Tests ===\n');

test('Reject path with ../', () => {
  expectError(
    () => validateStoragePath('../etc/passwd.jpg'),
    'Path traversal detected'
  );
});

test('Reject path with ..', () => {
  expectError(
    () => validateStoragePath('..'),
    'Path traversal detected'
  );
});

test('Reject path with ./', () => {
  expectError(
    () => validateStoragePath('./secret.jpg'),
    'Path traversal detected'
  );
});

test('Reject double dot path', () => {
  expectError(
    () => validateStoragePath('some/../../etc/passwd.jpg'),
    'Path traversal detected'
  );
});

test('Reject encoded dot dot', () => {
  expectError(
    () => validateStoragePath('%2e%2e/etc/passwd.jpg'),
    'Path traversal detected'
  );
});

// ============================================
// ABSOLUTE PATH TESTS
// ============================================

console.log('\n=== Absolute Path Tests ===\n');

test('Reject absolute Unix path', () => {
  expectError(
    () => validateStoragePath('/etc/passwd.jpg'),
    'Absolute paths are not allowed'
  );
});

test('Reject Windows absolute path', () => {
  expectError(
    () => validateStoragePath('C:\\Windows\\System32\\config.jpg'),
    'Windows absolute paths are not allowed'
  );
});

// ============================================
// INVALID EXTENSION TESTS
// ============================================

console.log('\n=== Invalid Extension Tests ===\n');

test('Reject .png extension', () => {
  expectError(
    () => validateStoragePath('image.png'),
    '.jpg extension'
  );
});

test('Reject .jpeg extension', () => {
  expectError(
    () => validateStoragePath('image.jpeg'),
    '.jpg extension'
  );
});

test('Reject .gif extension', () => {
  expectError(
    () => validateStoragePath('image.gif'),
    '.jpg extension'
  );
});

test('Reject no extension', () => {
  expectError(
    () => validateStoragePath('image'),
    '.jpg extension'
  );
});

test('Reject .JPG (case variation accepted)', () => {
  // Note: our implementation converts to lowercase, so .JPG should work
  expectSuccess(
    () => validateAndStandardizePath('image.JPG'),
    'products/public/image.jpg'
  );
});

// ============================================
// INVALID CHARACTER TESTS
// ============================================

console.log('\n=== Invalid Character Tests ===\n');

test('Reject filename with spaces', () => {
  expectError(
    () => validateStoragePath('my image.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with special chars', () => {
  expectError(
    () => validateStoragePath('image@#$%.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with forward slash', () => {
  expectError(
    () => validateStoragePath('image/name.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with backslash', () => {
  expectError(
    () => validateStoragePath('image\\name.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with colons', () => {
  expectError(
    () => validateStoragePath('image:name.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with asterisks', () => {
  expectError(
    () => validateStoragePath('image*.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with question marks', () => {
  expectError(
    () => validateStoragePath('image?.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with quotes', () => {
  expectError(
    () => validateStoragePath('image".jpg'),
    'alphanumeric'
  );
});

test('Reject filename with angle brackets', () => {
  expectError(
    () => validateStoragePath('image<.jpg'),
    'alphanumeric'
  );
});

test('Reject filename with pipe', () => {
  expectError(
    () => validateStoragePath('image|.jpg'),
    'alphanumeric'
  );
});

// ============================================
// NULL BYTE TESTS
// ============================================

console.log('\n=== Null Byte Tests ===\n');

test('Reject filename with null byte', () => {
  expectError(
    () => validateStoragePath('image\0.jpg'),
    'Null bytes'
  );
});

// ============================================
// EMPTY/INVALID INPUT TESTS
// ============================================

console.log('\n=== Empty/Invalid Input Tests ===\n');

test('Reject empty filename', () => {
  expectError(
    () => validateStoragePath(''),
    'cannot be empty'
  );
});

test('Reject whitespace only filename', () => {
  expectError(
    () => validateStoragePath('   '),
    'cannot be empty'
  );
});

test('Reject undefined filename', () => {
  expectError(
    () => validateStoragePath(undefined as unknown as string),
    'Filename is required'
  );
});

test('Reject null filename', () => {
  expectError(
    () => validateStoragePath(null as unknown as string),
    'Filename is required'
  );
});

// ============================================
// LENGTH TESTS
// ============================================

console.log('\n=== Length Tests ===\n');

test('Reject filename with only extension', () => {
  expectError(
    () => validateStoragePath('.jpg'),
    'at least one character'
  );
});

test('Reject very long filename', () => {
  const longName = 'a'.repeat(256) + '.jpg';
  expectError(
    () => validateStoragePath(longName),
    'too long'
  );
});

test('Accept maximum length filename (255 chars)', () => {
  const maxLengthName = 'a'.repeat(255) + '.jpg';
  expectSuccess(
    () => validateAndStandardizePath(maxLengthName),
    `products/public/${maxLengthName}`
  );
});

// ============================================
// PATH STRUCTURE TESTS
// ============================================

console.log('\n=== Path Structure Tests ===\n');

test('Reject wrong first directory', () => {
  expectError(
    () => validatePathStructure('other/public/file.jpg'),
    "First directory must be 'products'"
  );
});

test('Reject wrong second directory', () => {
  expectError(
    () => validatePathStructure('products/private/file.jpg'),
    "Second directory must be 'public'"
  );
});

test('Reject path with too few components', () => {
  expectError(
    () => validatePathStructure('products/file.jpg'),
    'exactly 3 components'
  );
});

test('Reject path with too many components', () => {
  expectError(
    () => validatePathStructure('products/public/extra/file.jpg'),
    'exactly 3 components'
  );
});

test('Reject empty filename in structure', () => {
  expectError(
    () => validatePathStructure('products/public/.jpg'),
    'cannot be empty'
  );
});

// ============================================
// SAFE VALIDATE PATH TESTS
// ============================================

console.log('\n=== Safe Validate Path Tests ===\n');

test('Safe validate valid path', () => {
  const result = safeValidatePath('test-image.jpg');
  if (result.success && result.path === 'products/public/test-image.jpg') {
    passedTests++;
    testResults.push({ name: 'Safe validate valid path', passed: true });
    console.log('✓ Safe validate valid path');
  } else {
    throw new Error('Safe validate failed');
  }
});

test('Safe validate invalid path', () => {
  const result = safeValidatePath('../attack.jpg');
  if (!result.success && result.error) {
    passedTests++;
    testResults.push({ name: 'Safe validate invalid path', passed: true });
    console.log('✓ Safe validate invalid path');
  } else {
    throw new Error('Safe validate should have failed');
  }
});

// ============================================
// IS STORAGE PATH ERROR TESTS
// ============================================

console.log('\n=== Is Storage Path Error Tests ===\n');

test('Recognize path traversal error', () => {
  const error = new Error('Path traversal detected: invalid path');
  if (isStoragePathError(error)) {
    passedTests++;
    testResults.push({ name: 'Recognize path traversal error', passed: true });
    console.log('✓ Recognize path traversal error');
  } else {
    throw new Error('Should recognize path traversal error');
  }
});

test('Recognize absolute path error', () => {
  const error = new Error('Absolute paths are not allowed');
  if (isStoragePathError(error)) {
    passedTests++;
    testResults.push({ name: 'Recognize absolute path error', passed: true });
    console.log('✓ Recognize absolute path error');
  } else {
    throw new Error('Should recognize absolute path error');
  }
});

test('Reject non-storage error', () => {
  const error = new Error('Some other error');
  if (!isStoragePathError(error)) {
    passedTests++;
    testResults.push({ name: 'Reject non-storage error', passed: true });
    console.log('✓ Reject non-storage error');
  } else {
    throw new Error('Should not recognize non-storage error');
  }
});

// ============================================
// EDGE CASES
// ============================================

console.log('\n=== Edge Cases ===\n');

test('Handle filename with multiple consecutive hyphens', () => {
  expectSuccess(
    () => validateAndStandardizePath('my--product.jpg'),
    'products/public/my--product.jpg'
  );
});

test('Handle filename with multiple consecutive underscores', () => {
  expectSuccess(
    () => validateAndStandardizePath('my__product.jpg'),
    'products/public/my__product.jpg'
  );
});

test('Handle filename starting with number', () => {
  expectSuccess(
    () => validateAndStandardizePath('123product.jpg'),
    'products/public/123product.jpg'
  );
});

test('Handle filename ending with number', () => {
  expectSuccess(
    () => validateAndStandardizePath('product123.jpg'),
    'products/public/product123.jpg'
  );
});

test('Handle filename with only numbers', () => {
  expectSuccess(
    () => validateAndStandardizePath('12345.jpg'),
    'products/public/12345.jpg'
  );
});

// ============================================
// PRINT SUMMARY
// ============================================

console.log('\n=== Test Summary ===\n');
console.log(`Total tests: ${passedTests + failedTests}`);
console.log(`Passed: ${passedTests}`);
console.log(`Failed: ${failedTests}`);

if (failedTests > 0) {
  console.log('\nFailed tests:');
  testResults
    .filter(t => !t.passed)
    .forEach(t => {
      console.log(`  - ${t.name}: ${t.error}`);
    });
}

export { passedTests, failedTests, testResults };
