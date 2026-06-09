# email-validator

A synchronous, **zero-dependency** Node.js module that validates email addresses.
It checks standard email format and detects disposable email providers
(e.g. mailinator, 10minutemail), returning a single result object.

## Install / Setup

No runtime dependencies. Clone the project and install dev dependencies (Jest) to run tests:

```bash
npm install
```

Requires Node.js 18+.

## Usage

```js
const { validateEmail } = require('./src/index');

validateEmail('user@example.com');
// → { valid: true, reason: null, isDisposable: false }

validateEmail('user@mailinator.com');
// → { valid: true, reason: null, isDisposable: true }

validateEmail('not-an-email');
// → { valid: false, reason: 'invalid format', isDisposable: false }
```

## The result object

`validateEmail(email)` always returns an object with exactly these three fields:

| Field          | Type              | Meaning                                                        |
| -------------- | ----------------- | ------------------------------------------------------------- |
| `valid`        | `boolean`         | **Format only.** `true` if the address is syntactically valid. |
| `reason`       | `string \| null`  | `null` when valid; otherwise a machine-readable reason code.   |
| `isDisposable` | `boolean`         | `true` if the domain (or a parent domain) is a known disposable provider. |

### Key design point: `valid` and `isDisposable` are independent

A disposable address is still **syntactically valid**. So
`user@mailinator.com` returns `{ valid: true, isDisposable: true }`.

The module does **not** decide policy for you — it reports both signals and lets
the caller choose. To reject disposable addresses, check both fields:

```js
const r = validateEmail(input);
const accepted = r.valid && !r.isDisposable;
```

### `reason` codes

| Code             | When                                                    |
| ---------------- | ------------------------------------------------------- |
| `null`           | Address is valid.                                       |
| `not_a_string`   | Input was not a string (null, number, object, …).       |
| `empty`          | Input was empty or whitespace-only.                     |
| `too_long`       | Address exceeds 254 characters (RFC 5321 ceiling).      |
| `invalid format` | Failed the format check.                                |

## Validation scope

- **Format** uses a *pragmatic* regular expression that accepts ~99% of real-world
  addresses. It is intentionally **not** full RFC 5322 — quoted local parts
  (`"john doe"@x.com`) and IP-literal domains (`user@[192.168.0.1]`) are rejected.
- **ASCII only.** Internationalized addresses are rejected as `invalid format`:
  Unicode local parts (`üser@x.com`) and internationalized/IDN domains
  (`user@münchen.de`, `用户@例え.jp`). Punycode-encoded domains (`user@xn--mnchen-3ya.de`)
  are accepted, since they are ASCII.
- **Domains must be dotted, public-style hostnames.** Dotless/intranet domains
  (`user@localhost`) and trailing-dot root FQDNs (`user@example.com.`) are rejected.
- Input is trimmed and lowercased before any checks, so casing and surrounding
  whitespace never affect the result.
- **No network calls.** There is no DNS/MX lookup; deliverability is out of scope.

The reason codes are also exported as a frozen `REASONS` object so callers can
avoid hardcoding strings:

```js
const { validateEmail, REASONS } = require('./src/index');
if (validateEmail(input).reason === REASONS.INVALID_FORMAT) { /* … */ }
```

## Disposable detection

> **Best-effort, not a security control.** The disposable list is a static,
> non-exhaustive snapshot that goes stale and is trivially bypassed by any
> provider not yet listed. Treat `isDisposable` as a *signal*, not a boundary —
> do not rely on it as the sole defense against abuse or fraud.

The disposable check compares the address's domain against a bundled static list
in [`src/disposable-domains.json`](./src/disposable-domains.json).

Matching is done on the **registrable domain and any parent domain**, so a
subdomain of a listed provider is also flagged:

```js
validateEmail('user@mail.mailinator.com').isDisposable; // → true (matches listed mailinator.com)
```

A bare TLD never matches, and only exact domain-label boundaries count — e.g.
`notmailinator.com` is **not** treated as disposable.

### Updating the list

`src/disposable-domains.json` is a plain JSON array of lowercase, bare
registrable domains (no protocol, no `www`):

```json
[
  "10minutemail.com",
  "mailinator.com"
]
```

To extend coverage, add new domains to the array. Notes:

- Use **lowercase** and the **registrable domain only** (e.g. `mailinator.com`,
  not `www.mailinator.com` or `https://mailinator.com`).
- Subdomains are covered automatically by parent-domain matching — you do not
  need to list `mail.mailinator.com` separately.
- Sibling TLDs are **not** inferred — list `guerrillamail.com`, `guerrillamail.net`,
  etc. separately if you want each covered.

## Running tests

```bash
npm test
```

Tests live in [`tests/index.test.js`](./tests/index.test.js) and run on Jest.

## Project layout

```
.
├── src/
│   ├── index.js                 # validateEmail() + isDisposableDomain()
│   └── disposable-domains.json  # bundled static disposable-provider list
├── tests/
│   └── index.test.js            # Jest suite
├── package.json
└── README.md
```
