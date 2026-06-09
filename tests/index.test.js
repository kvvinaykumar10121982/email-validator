'use strict';

// Tests live in tests/ and the module under src/, so reach up one level.
const { validateEmail, isDisposableDomain, REASONS } = require('../src/index');

describe('validateEmail — valid formats', () => {
  test.each([
    ['plain address', 'user@example.com'],
    ['subdomain domain', 'user@mail.example.co.uk'],
    ['plus tagging', 'user+tag@example.com'],
    ['dotted local part', 'first.last@example.com'],
    ['digits and dashes', 'u123@my-domain.io'],
  ])('%s -> valid:true, reason:null', (_label, email) => {
    const result = validateEmail(email);
    expect(result.valid).toBe(true);
    expect(result.reason).toBeNull();
  });

  test('uppercase input is normalized and accepted', () => {
    // Confirms trim()+toLowerCase() runs before format/disposable checks.
    const result = validateEmail('  USER@Example.COM  ');
    expect(result.valid).toBe(true);
    expect(result.reason).toBeNull();
  });
});

describe('validateEmail — invalid formats', () => {
  test.each([
    ['missing @', 'userexample.com'],
    ['missing domain', 'user@'],
    ['missing local part', '@example.com'],
    ['missing TLD', 'user@example'],
    ['one-letter TLD', 'user@example.c'],
    ['leading dot in local', '.user@example.com'],
    ['trailing dot in local', 'user.@example.com'],
    ['consecutive dots', 'us..er@example.com'],
    ['space inside', 'us er@example.com'],
    ['double @', 'user@@example.com'],
    ['hyphen-led label', 'user@-example.com'],
    // M1: ASCII-only is an intentional scope decision — pin the current behavior
    // so a future regex change to these can't pass silently.
    ['unicode local part', 'üser@example.com'],
    ['unicode (IDN) domain', 'user@münchen.de'],
    ['non-latin script', '用户@例え.jp'],
    // L4: dotless/intranet domains and trailing-dot FQDNs are rejected by design.
    ['dotless domain (localhost)', 'user@localhost'],
    ['trailing-dot FQDN', 'user@example.com.'],
  ])('%s -> valid:false, reason:invalid format', (_label, email) => {
    const result = validateEmail(email);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('invalid format');
    expect(result.isDisposable).toBe(false);
  });
});

describe('validateEmail — input guarding', () => {
  test.each([
    ['null', null],
    ['undefined', undefined],
    ['number', 42],
    ['object', {}],
    ['array', []],
  ])('%s -> reason:not_a_string', (_label, input) => {
    const result = validateEmail(input);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('not_a_string');
    expect(result.isDisposable).toBe(false);
  });

  test.each([
    ['empty string', ''],
    ['whitespace only', '   '],
  ])('%s -> reason:empty', (_label, input) => {
    const result = validateEmail(input);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('empty');
  });

  test('over-254-char address -> reason:too_long', () => {
    // Build a local part long enough to push the whole address past 254 chars.
    const longLocal = 'a'.repeat(250);
    const result = validateEmail(`${longLocal}@example.com`);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('too_long');
  });

  // L3: pin the exact 254/255 boundary so a future `>` vs `>=` slip is caught.
  test('exactly 254 chars -> valid', () => {
    const domain = '@example.com'; // 12 chars
    const local = 'a'.repeat(254 - domain.length); // total = 254
    const email = `${local}${domain}`;
    expect(email.length).toBe(254);
    expect(validateEmail(email).valid).toBe(true);
  });

  test('exactly 255 chars -> reason:too_long', () => {
    const domain = '@example.com'; // 12 chars
    const local = 'a'.repeat(255 - domain.length); // total = 255
    const email = `${local}${domain}`;
    expect(email.length).toBe(255);
    expect(validateEmail(email).reason).toBe('too_long');
  });
});

describe('validateEmail — disposable detection', () => {
  test('valid disposable address -> valid:true AND isDisposable:true', () => {
    // The core semantic: disposable does NOT make the address invalid.
    const result = validateEmail('user@mailinator.com');
    expect(result).toEqual({ valid: true, reason: null, isDisposable: true });
  });

  test('subdomain of a disposable domain is still disposable', () => {
    const result = validateEmail('user@mail.mailinator.com');
    expect(result.valid).toBe(true);
    expect(result.isDisposable).toBe(true);
  });

  test('non-disposable valid address -> isDisposable:false', () => {
    const result = validateEmail('user@gmail.com');
    expect(result.valid).toBe(true);
    expect(result.isDisposable).toBe(false);
  });
});

describe('validateEmail — result shape', () => {
  test('always returns exactly { valid, reason, isDisposable } with correct types', () => {
    for (const email of ['user@example.com', 'bad', '', null, 'user@mailinator.com']) {
      const result = validateEmail(email);
      expect(Object.keys(result).sort()).toEqual(['isDisposable', 'reason', 'valid']);
      expect(typeof result.valid).toBe('boolean');
      expect(typeof result.isDisposable).toBe('boolean');
      expect(result.reason === null || typeof result.reason === 'string').toBe(true);
    }
  });
});

describe('REASONS export', () => {
  test('is frozen and matches the codes returned by validateEmail', () => {
    // N6: callers should be able to compare against REASONS instead of literals.
    expect(Object.isFrozen(REASONS)).toBe(true);
    expect(validateEmail(null).reason).toBe(REASONS.NOT_A_STRING);
    expect(validateEmail('').reason).toBe(REASONS.EMPTY);
    expect(validateEmail('bad').reason).toBe(REASONS.INVALID_FORMAT);
  });
});

describe('isDisposableDomain (unit)', () => {
  test('exact listed domain matches', () => {
    expect(isDisposableDomain('mailinator.com')).toBe(true);
  });

  test('parent-domain match for a subdomain', () => {
    expect(isDisposableDomain('mail.mailinator.com')).toBe(true);
  });

  test('case-insensitive match', () => {
    expect(isDisposableDomain('MailInator.COM')).toBe(true);
  });

  test('unrelated domain does not match', () => {
    expect(isDisposableDomain('gmail.com')).toBe(false);
  });

  test('near-miss substring must NOT match', () => {
    // Guards against accidental substring/suffix matching: "notmailinator.com"
    // contains "mailinator" but is a different registrable domain.
    expect(isDisposableDomain('notmailinator.com')).toBe(false);
  });

  test('bare TLD never matches', () => {
    expect(isDisposableDomain('com')).toBe(false);
  });

  test('non-string / empty input returns false', () => {
    expect(isDisposableDomain('')).toBe(false);
    expect(isDisposableDomain(null)).toBe(false);
  });
});
