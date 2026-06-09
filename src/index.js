'use strict';

const disposableDomains = require('./disposable-domains.json');

// Fail fast at startup with a clear message if the bundled data is malformed,
// rather than a cryptic ".map is not a function" later.
if (!Array.isArray(disposableDomains)) {
  throw new TypeError('disposable-domains.json must be a JSON array of domain strings');
}

// Pre-build a Set once at module load for O(1) membership tests instead of
// re-scanning the array on every call. trim()+toLowerCase() each entry so stray
// whitespace or casing in the data file can't silently break a match.
const DISPOSABLE_SET = new Set(disposableDomains.map((d) => String(d).trim().toLowerCase()));

// Machine-readable reason codes. Exported (and frozen) so callers can compare
// against REASONS.INVALID_FORMAT instead of hardcoding a string that could typo.
const REASONS = Object.freeze({
  NOT_A_STRING: 'not_a_string',
  EMPTY: 'empty',
  TOO_LONG: 'too_long',
  INVALID_FORMAT: 'invalid format',
});

// Pragmatic email format check — covers ~99% of real addresses, NOT full RFC 5322
// (intentionally excludes quoted local parts and IP-literal domains).
// Built from named fragments so the intent of each segment stays readable:
//   - LOCAL_PART : 1+ allowed chars, dot-separated, with no leading/trailing/consecutive dots
//   - DOMAIN_LABEL: a single hostname label that cannot start or end with a hyphen
const LOCAL_PART = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*";
const DOMAIN_LABEL = '[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?';
// Full pattern: local "@" one-or-more labels each followed by a dot, then a 2+ letter TLD.
// Anchored with ^...$ so the WHOLE string must match (no partial/substring acceptance).
const FORMAT_RE = new RegExp(`^${LOCAL_PART}@(?:${DOMAIN_LABEL}\\.)+[A-Za-z]{2,}$`);

const MAX_LENGTH = 254; // RFC 5321 hard ceiling for a full address; reject before regex work.

/**
 * Validate an email address.
 *
 * `valid` reflects FORMAT ONLY. `isDisposable` is an independent informational
 * signal — a syntactically valid disposable address returns
 * { valid: true, isDisposable: true }. Callers decide whether to reject disposables.
 *
 * @param {string} email
 * @returns {{ valid: boolean, reason: string|null, isDisposable: boolean }}
 */
function validateEmail(email) {
  // Guard non-strings first so later string methods can't throw.
  if (typeof email !== 'string') {
    return { valid: false, reason: REASONS.NOT_A_STRING, isDisposable: false };
  }

  // Normalize once: trim surrounding whitespace, lowercase for case-insensitive
  // comparison against the (lowercased) disposable set and TLD matching.
  const normalized = email.trim().toLowerCase();

  if (normalized.length === 0) {
    return { valid: false, reason: REASONS.EMPTY, isDisposable: false };
  }

  // Length check before regex: cheap, and protects the regex from pathological input.
  if (normalized.length > MAX_LENGTH) {
    return { valid: false, reason: REASONS.TOO_LONG, isDisposable: false };
  }

  if (!FORMAT_RE.test(normalized)) {
    return { valid: false, reason: REASONS.INVALID_FORMAT, isDisposable: false };
  }

  // Format guarantees exactly one "@"; take everything after the last one as the domain.
  const domain = normalized.slice(normalized.lastIndexOf('@') + 1);

  // Disposability is computed ONLY after format passes, and never flips `valid`.
  return {
    valid: true,
    reason: null,
    isDisposable: isDisposableDomain(domain),
  };
}

/**
 * True if the domain, or any of its parent domains, is a known disposable provider.
 * e.g. "mail.mailinator.com" matches the listed "mailinator.com".
 *
 * Exported so it can be unit-tested directly and reused by callers.
 *
 * @param {string} domain  a domain string (cased input is handled here too)
 * @returns {boolean}
 */
function isDisposableDomain(domain) {
  if (typeof domain !== 'string' || domain.length === 0) {
    return false;
  }
  const labels = domain.toLowerCase().split('.');
  // Walk progressively shorter suffixes: full domain, then drop the leftmost label
  // each step. Stop before the bare TLD (i < length - 1) so a lone "com" never matches.
  for (let i = 0; i < labels.length - 1; i++) {
    const suffix = labels.slice(i).join('.');
    if (DISPOSABLE_SET.has(suffix)) {
      return true;
    }
  }
  return false;
}

module.exports = { validateEmail, isDisposableDomain, REASONS };
