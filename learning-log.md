# Frontend Development Learning Log

A running log of problems solved, core concepts learned, and mistakes to remember.

---

## Problem 1: Authenticated API Client (`APIClient`)

**Solution file:** [`01-api-client/apiClient.js`](./01-api-client/apiClient.js)

### Key Concepts Learned
- **Single Choke Point (`makeRequest`)**: Funnel `get`, `post`, `put`, and `delete` through one central method so auth, retries, logging, and rate limiting only need to be written once.
- **Token Lifecycle**: Store `token` and `tokenExpiry = Date.now() + expiresIn`, and check `this.tokenExpiry > Date.now()` before requests.
- **On-Demand vs. Proactive Refresh**:
  - *On-Demand (used here)*: Refreshes only when a request needs a token — avoids wasted background calls on idle tabs.
  - *Proactive*: Refreshes via `setTimeout` before expiry — best for latency-sensitive / real-time apps (trading dashboards, WebSockets, live chat).
- **Concurrency (Promise Deduplication)**: Store the in-flight `fetchToken()` Promise in `this.tokenFetchPromise` so multiple simultaneous requests share **one** token fetch instead of firing duplicates.
- **Retries & Exponential Backoff**: Loop `for (let attempt = 0; attempt <= retries; attempt++)` (1 initial try + `retries` retries) and wait `Math.pow(2, attempt) * 200` ms between retries.
- **Rate Limiting (Sliding Window)**: Track `requestTimestamps`, prune entries older than `windowMs`, and wait if `length >= maxRequests`.
- **Class vs. Factory Function**: Both are valid for JS services; classes make multiple isolated instances and `#private` helpers clean, while factory functions use closures.
- **Positional Parameters vs. Options Object Pattern**: JavaScript matches function parameters strictly by **position** (not by name) — `data = null` only sets a default value. When designing functions with 3+ parameters, wrap them in a single destructured object (`{ method, endpoint, data = null }`) so argument order doesn't matter.

### Mistakes Caught & Fixed
1. **`.finally((this.tokenFetchPromise = null))`** — Missing `() =>` caused `this.tokenFetchPromise = null` to run *immediately* instead of after the Promise settled. Always pass a callback: `.finally(() => { this.tokenFetchPromise = null; })`.
2. **Missing `let` in `for (attempt = 0; ...)`** — Class bodies run in strict mode, throwing `ReferenceError: attempt is not defined`. Always declare `let attempt = 0`.
3. **Swapped parameter order in `post` / `put` / `delete`** — Because JS matches arguments by position (even with default values like `data = null`), putting `options` before `data` caused callers' `data` to land in `options`. Always match the caller's order: `post`/`put` take `(endpoint, data, options)`, and `get`/`delete` take `(endpoint, options)` and pass `null` for `data`.
4. **Unreachable code after `throw`** — Always log *before* `throw`.
5. **Property casing typo (`baseUrl` vs `baseURL`)** — Keep casing consistent across constructor and methods.
6. **Matching API / test contracts** — Return `res` (not `res.data`) and re-throw the original `error` object when tests expect the raw response/error shape.

---

## Problem 231: Measure Function Execution Time (`measureExecutionTime`)

**Solution file:** [`02-measure-execution-time/measureExecutionTime.js`](./02-measure-execution-time/measureExecutionTime.js)

### Key Concepts Learned
- **Higher-Order Functions (HOFs)**: Wrapping any function `fn` with "before" and "after" logic without modifying `fn` itself.
- **Rest & Spread (`...args`)**: Accept any number of arguments with `...args` and forward them with `fn(...args)`.
- **Unified Sync + Async with `await`**: Inside an `async` function, `await fn(...args)` waits for async Promises *and* wraps synchronous return values in a resolved Promise.
- **How `await` pauses execution**: `await` pauses **only** the `async` function it's inside (lines below `await` wait), while synchronous code *outside* the function continues running.
- **`performance.now()` vs. `Date.now()`**:
  - Use `Date.now()` for wall-clock timestamps and expiry times (e.g., `tokenExpiry`).
  - Use `performance.now()` for measuring durations/benchmarking — it has sub-millisecond precision and is monotonic (never jumps backward if the system clock changes).
- **`try / finally`**: Putting the end timer and `console.log` inside `finally` guarantees execution time is still logged even if `fn(...args)` throws an error.

### Mistakes Caught & Fixed
1. **Missing `async` / `await`**: Calling `fn(...args)` without `await` returned a pending Promise immediately for async functions, logging `0ms` instead of the actual duration.
2. **Exact `console.log` format**: Tests check the exact string format (`Execution time: <X> milliseconds`), not just the raw number.
