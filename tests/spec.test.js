'use strict';

// Focused suite for the five explicitly-requested behaviors.
// Module lives in src/, tests in tests/ — reach up one level.
const { validateEmail } = require('../src/index');

describe('requested specs', () => {
  // 1. Happy path
  test('a valid normal email returns valid:true, isDisposable:false', () => {
    const result = validateEmail('alice@example.com');
    expect(result.valid).toBe(true);
    expect(result.isDisposable).toBe(false);
    expect(result.reason).toBeNull();
  });

  // 2. Disposable detection
  test('a mailinator email returns valid:true, isDisposable:true', () => {
    const result = validateEmail('alice@mailinator.com');
    expect(result.valid).toBe(true);
    expect(result.isDisposable).toBe(true);
    expect(result.reason).toBeNull();
  });

  // 3. Invalid format — reason is the agreed contract string 'invalid format'.
  test("'not-an-email' returns valid:false, reason:'invalid format'", () => {
    const result = validateEmail('not-an-email');
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('invalid format');
  });

  // 4. Empty input
  test("'' returns valid:false, reason:'empty'", () => {
    const result = validateEmail('');
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('empty');
  });

  // 5. Null input — per the chosen contract, null is a TYPE error, distinct from
  //    the empty string. It returns 'not_a_string' (not 'empty'), so the type/
  //    empty-string distinction is preserved.
  test("null returns valid:false, reason:'not_a_string'", () => {
    const result = validateEmail(null);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('not_a_string');
  });
});
