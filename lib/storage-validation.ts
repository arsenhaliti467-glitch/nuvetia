/**
 * Storage Path Validation Utilities
 * Validates and sanitizes file paths for Supabase storage uploads
 * Prevents path traversal attacks and ensures safe file paths
 */

/**
 * Validates and sanitizes a storage path for Supabase uploads
 * @param filename - The desired filename (without path)
 * @returns The standardized path: products/public/filename.jpg
 * @throws Error if the path is invalid or contains malicious patterns
 */
export function validateStoragePath(filename: string): string {
  // Validate filename is provided
  if (!filename || typeof filename !== 'string') {
    throw new Error('Filename is required and must be a string');
  }

  // Check for empty filename after trimming
  const trimmedFilename = filename.trim();
  if (!trimmedFilename) {
    throw new Error('Filename cannot be empty');
  }

  // Check for path traversal attempts
  if (trimmedFilename.includes('..') || trimmedFilename.includes('./') || trimmedFilename.includes('.//')) {
    throw new Error('Path traversal detected: invalid path components found');
  }

  // Check for absolute paths
  if (trimmedFilename.startsWith('/') || trimmedFilename.startsWith('\\')) {
    throw new Error('Absolute paths are not allowed');
  }

  // Check for Windows-style absolute paths
  if (/^[A-Za-z]:/.test(trimmedFilename)) {
    throw new Error('Windows absolute paths are not allowed');
  }

  // Check for null bytes
  if (trimmedFilename.includes('\0')) {
    throw new Error('Null bytes are not allowed in filename');
  }

  const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
  
  // Check if file has any allowed extension
  const isValidExtension = ALLOWED_EXTENSIONS.some(ext => trimmedFilename.toLowerCase().endsWith(ext));
  if (!isValidExtension) {
    throw new Error(`Filename must have one of these extensions: ${ALLOWED_EXTENSIONS.join(', ')}`);
  }

  // Validate filename contains only allowed characters
  // Allowed: alphanumeric (a-z, A-Z, 0-9), hyphens (-), underscores (_), and allowed extensions
  // Find the extension and get filename without it
  const lastDotIndex = trimmedFilename.lastIndexOf('.');
  const filenameWithoutExtension = trimmedFilename.substring(0, lastDotIndex);
  const allowedPattern = /^[a-zA-Z0-9_-]+$/;
  
  if (!allowedPattern.test(filenameWithoutExtension)) {
    throw new Error('Filename can only contain alphanumeric characters, hyphens, and underscores');
  }

  // Validate filename length (reasonable limits)
  if (filenameWithoutExtension.length < 1) {
    throw new Error('Filename must have at least one character before the extension');
  }
  if (filenameWithoutExtension.length > 255) {
    throw new Error('Filename is too long (maximum 255 characters before extension)');
  }

  // Construct and return the standardized path
  return `products/public/${trimmedFilename}`;
}

/**
 * Validates that a path has exactly 3 components
 * @param path - The full path to validate
 * @returns true if path has exactly 3 components
 * @throws Error if path structure is invalid
 */
export function validatePathStructure(path: string): void {
  const components = path.split('/');
  
  if (components.length !== 3) {
    throw new Error(`Path must have exactly 3 components (e.g., products/public/filename.jpg), got ${components.length}`);
  }

  const [directory1, directory2, filename] = components;

  // Validate first directory is 'products'
  if (directory1 !== 'products') {
    throw new Error(`First directory must be 'products', got '${directory1}'`);
  }

  // Validate second directory is 'public'
  if (directory2 !== 'public') {
    throw new Error(`Second directory must be 'public', got '${directory2}'`);
  }

  // Validate filename is not empty
  if (!filename || filename.trim() === '') {
    throw new Error('Filename cannot be empty');
  }
}

/**
 * Combines path validation and structure validation
 * @param filename - The desired filename
 * @returns The validated and standardized path
 */
export function validateAndStandardizePath(filename: string): string {
  const standardizedPath = validateStoragePath(filename);
  validatePathStructure(standardizedPath);
  return standardizedPath;
}

/**
 * Type guard to check if a value is a valid storage path error
 * @param error - Any error object
 * @returns true if error is a storage path validation error
 */
export function isStoragePathError(error: unknown): error is Error {
  return (
    error instanceof Error && (
      error.message.includes('Path traversal') ||
      error.message.includes('absolute paths') ||
      error.message.includes('.jpg extension') ||
      error.message.includes('alphanumeric')
    )
  );
}

/**
 * Result type for validation operations
 */
export interface ValidationResult {
  success: boolean;
  path?: string;
  error?: string;
}

/**
 * Safe validation function that returns a result object
 * @param filename - The filename to validate
 * @returns ValidationResult with success status and path or error message
 */
export function safeValidatePath(filename: string): ValidationResult {
  try {
    const path = validateAndStandardizePath(filename);
    return { success: true, path };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown validation error'
    };
  }
}
