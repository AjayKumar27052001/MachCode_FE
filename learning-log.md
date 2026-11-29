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

-------------------------------------------------------------------------------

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

---

## Problem 3: Async `+=` & `await` Evaluation Order (`num += await 2`)

```js
let num = 0;

async function increment() {
  num += await 2;
  console.log(num);
}

increment();
num += 1;
console.log(num);
// Output: 1, then 2
```

### Key Concepts Learned
- **Left-to-right evaluation before `await`**: `num += await 2` evaluates as `num = num + (await 2)`. JavaScript reads the left-hand `num` (`0`) **before** pausing at `await 2`.
- **Microtask Queue**: While `increment()` is paused at `await 2`, synchronous code outside (`num += 1`, `console.log(num)`) runs first and logs `1`. When the microtask resumes, it uses the saved `0` (`0 + 2 = 2`) and logs `2`.
- **Contrast**: Writing `const val = await 2; num += val;` reads `num` *after* `await` resumes, producing `1`, then `3`.

---

## Problem 240: `composeAsync`

**Solution file:** [`04-compose-async/composeAsync.js`](./04-compose-async/composeAsync.js)

### Key Concepts Learned
- **Function Composition (Right-to-Left)**: Combining multiple functions into one pipeline (`composeAsync(f, g, h)(x)` runs `h(x)` → `g(...)` → `f(...)`), the same pattern used by Redux's `compose()` and async data pipelines.
- **Closure / Function Factory vs. Recursion**: `composeAsync(...fns)` does **not** call itself (not recursion); it creates and **returns a new `async function (...args)`** that remembers `fns` via closure.
- **Outer vs. Inner `async`**: `composeAsync` itself must **not** be `async` (otherwise it returns a Promise instead of a callable function); only the returned inner function is `async`.
- **Multiple Initial Arguments**: Pass `...args` to the rightmost function (`fns[fns.length - 1](...args)`), then pass the single resolved `result` to each subsequent function going right-to-left.

### Mistakes Caught & Fixed
1. **Making `composeAsync` itself `async`**: Caused `composeAsync(...)("hello")` to fail because `async` functions return a Promise, not a function.
2. **Forgetting to invoke the rightmost function**: Writing `let result = fns[fns.length - 1]` stored the function reference instead of calling `await fns[fns.length - 1](...args)`.
3. **Loop index typo (`fns[fns.length - 2]`)**: Set `i` to a function instead of the numeric index `fns.length - 2`.
4. **Calling `result(fns[i])` backwards**: `fns[i]` is the function and `result` is the data — always call `await fns[i](result)`.

---

## Problem 5: `getPreferredResponse` (Priority Promise Race)

**Solution file:** [`05-get-preferred-response/getPreferredResponse.js`](./05-get-preferred-response/getPreferredResponse.js)

### Key Concepts Learned
- **Priority Promise Race / Hedged Requests**: Query multiple ranked endpoints in parallel (primary, backup, fallback) and resolve as soon as the highest-priority winner is known without waiting for slower, lower-priority ones.
- **Scoreboard + Referee Pattern**: Track each endpoint's state (`pending`, `fulfilled`, `rejected`) in a `states` array. On every `.then()` or `.catch()`, scan from index `0` upwards: stop on `pending`, resolve on `fulfilled`, skip `rejected`, and reject if all failed.
- **`fetch()` HTTP Error Gotcha**: `fetch()` only rejects on network errors, **not** on `404` or `500`. Always check `if (!res.ok) throw new Error(...)` (`res.ok` is `true` only for status `200–299`).

### My Doubts & Answers
1. **Doubt:** *Why can't we use `Promise.all`, `Promise.any`, or `Promise.allSettled`?*
   - **Answer:** `Promise.all` / `Promise.allSettled` wait for **all** requests to finish (e.g., if `api0` succeeds in 100ms and `api1` takes 5s, you waste 4.9s waiting), and `Promise.any` returns the **fastest** instead of the **highest-priority**. So we manage it manually with `new Promise((resolve, reject) => ...)`.
2. **Doubt:** *Why do we call `checkWinner()` in both `.then()` and `.catch()`, and how does it decide?*
   - **Answer:** Think of `states` as a scoreboard and `checkWinner()` as a referee who always checks from seat `0`. If seat `1` succeeds first, seat `0` is still `pending`, so the referee waits. When seat `0` later fails (`.catch()`), waking the referee lets it skip seat `0` and immediately declare seat `1` the winner.
3. **Doubt:** *Doesn't `forEach` visit index `0`, then `1`, then `2` one by one — how does that run in parallel?*
   - **Answer:** Because we did **not** put `await` inside `forEach`, each `fetch(url)` starts in the background immediately without blocking. The whole loop finishes in < 0.1ms, so all network requests fly in parallel.
4. **Doubt:** *If `.then()` already got the data for an endpoint, why do we still need `checkWinner()`?*
   - **Answer:** There are **two** levels of Promises: each `fetch(url)` is an **inner** Promise that only knows about itself, while `getPreferredResponse` returns one **outer** Promise to the caller. `.then()` just saves that URL's result on the scoreboard; `checkWinner()` decides when it's safe to resolve the outer Promise.
5. **Doubt:** *Why should `api2` (200ms) beat `api3` (100ms) if `api3` was faster? What's the loss in returning `api3` immediately?*
   - **Answer:** Endpoints are ranked by **data quality/freshness** (e.g., live DB > replica > stale cache). Because a `Promise` can only resolve **once**, resolving early with `api3` throws away fresher data from `api2`/`api0`. We store `api3` as a backup in case higher-priority ones fail.
6. **Doubt:** *What happens if you put `.catch(err => ({ error: err.message }))` inside `Promise.allSettled(...)`?*
   - **Answer:** Returning a normal value from `.catch()` **swallows the rejection** and turns it into `status: "fulfilled"`, so `Promise.allSettled` thinks the failed request succeeded!

### Mistakes Caught & Fixed
1. **Arrow function returning an object without `(...)`**: `() => { status: "pending" }` is parsed as a function body and returns `undefined`. Always wrap object literals in parentheses: `() => ({ status: "pending" })`.
2. **Assignment `=` instead of comparison `===` + missing `return`**: `if (states[i].status = "fulfilled")` overwrites the status instead of comparing, and omitting `return` after `resolve(...)` lets the loop continue to `reject(...)`.
3. **Using `=` instead of `:` inside object literals**: Write `{ status: "fulfilled", value: data }`, not `{ status="fulfilled", value=data }`.

---

## Problem 6: `debounce`

**Solution file:** [`06-debounce/debounce.js`](./06-debounce/debounce.js)

### Key Concepts Learned
- **Debouncing (Elevator Door Analogy)**: Delays executing `func` until `delay` ms have passed since the *last* call. Every new call resets the timer (`clearTimeout` + `setTimeout`). Used for search autocomplete, window resize, and auto-saving forms.
- **Closure (`let timerId`)**: Keeps `timerId` private across calls so each new invocation can cancel the previous timer.
- **Preserving `this` Context (`func.apply(this, args)`)**: Return a regular `function (...args)` (not an arrow function) so it receives the caller's `this`, and use `func.apply(this, args)` inside `setTimeout`'s arrow callback.

### My Doubts & Answers
1. **Doubt:** *What does `this` context mean, why do we need `func.apply(this, args)`, and why do interviewers care so much?*
   - **Answer:** If a debounced function is used as an object method (`user.debouncedSayHi()`), calling `func(...args)` inside `setTimeout` loses `user` so `this.name` becomes `undefined`. Using `func.apply(this, args)` preserves `this` (`user`) and passes all arguments — making `debounce` work on standalone functions, object/class methods, and DOM event listeners alike.

---

## Problem 7: Event Logging `SDK` (Analytics Queue)

**Solution file:** [`07-analytics-sdk/sdk.js`](./07-analytics-sdk/sdk.js)

### Key Concepts Learned
- **FIFO Event Queue (`push` / `shift`)**: Buffers analytics events in `this.queue` and sends them strictly in order, one by one.
- **Concurrency Lock (`this.isProcessing`)**: Prevents multiple `sdk.send()` calls from running duplicate loops over the same queue at the same time; always released in `finally`.
- **Retries with Attempt Counter**: Retries failed events up to `maxRetries` (3) times before moving to the next event; simulates failure on every 5th attempt (`count % 5 === 0`).

### My Doubts & Answers
1. **Doubt:** *What is an SDK and how would a real hotel booking website use this script (like Adobe Analytics)?*
   - **Answer:** An SDK is a reusable toolbox library. Our `SDK` is a mini version of the same engine inside Adobe Analytics / Google Analytics. A hotel website creates one shared `sdk` instance, calls `sdk.log("clicked_book")` + `sdk.send()` on user clicks, and in production replaces `#makeRequest` with a real `fetch("https://your-api.com/events", { method: "POST", ... })`.
2. **Doubt:** *Why add events to `this.queue` inside `log()`, and why doesn't `class SDK` call `log()` itself?*
   - **Answer:** `SDK` is a generic library — it doesn't know what buttons exist on your site, so your app calls `sdk.log(...)`. Storing events in `this.queue` guarantees strict FIFO order, safe retries without losing later events, and flexible sending.
3. **Doubt:** *If `sdk.log("event 6")` is called while `sdk.send()` is still running, how does it get picked up automatically?*
   - **Answer:** Because `while (this.queue.length > 0)` re-checks the queue length after every `await`, any new event pushed during a network pause is automatically processed before the loop exits.
4. **Doubt:** *Why did we put `setTimeout(..., 100)` inside `#makeRequest`?*
   - **Answer:** Only to simulate a real network delay (50–200ms) in this practice problem. In a real app, you delete `setTimeout` and use `fetch(...)`.
