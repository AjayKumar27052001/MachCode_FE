// DO NOT CHANGE
// use these methods to simulate server calls
let fetchToken = async () => {
  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 100));
  return { token: "abc123", expiresIn: 3600000 }; // 1 hour
};

// DO NOT CHANGE
// Makes an API call, requires valid token
// Returns: Response data or error
let mockAPI = (token) => {
  if (!token) {
    return Promise.reject({
      success: false,
      status: 400,
      error: "Authentication failed",
    });
  }

  if (Math.random() > 0.9) {
    return Promise.reject({
      success: false,
      status: 500,
      error: "API failed",
    });
  }

  return new Promise((resolve) => {
    setTimeout(() => {
      return resolve({
        success: true,
        status: 200,
        data: {
          items: [
            { id: 1, title: "Question 1" },
            { id: 2, title: "Question 2" },
          ],
          total: 2,
        },
      });
    }, 500);
  });
};

class APIClient {
  constructor(baseUrl = "", debug = false, maxRequests = 3, windowMs = 1000) {
    this.baseUrl = baseUrl;
    this.token = null;
    this.tokenExpiry = null;
    this.tokenFetchPromise = null;
    this.debug = debug;
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.requestTimestamps = [];
  }

  #log(...args) {
    if (this.debug) {
      console.log("[APIClient]", ...args);
    }
  }

  hasValidToken() {
    return (
      this.token !== null &&
      this.tokenExpiry !== null &&
      this.tokenExpiry > Date.now()
    );
  }

  async waitForRateLimit() {
    while (true) {
      const now = Date.now();
      this.requestTimestamps = this.requestTimestamps.filter(
        (ts) => now - ts < this.windowMs
      );
      if (this.requestTimestamps.length < this.maxRequests) {
        this.requestTimestamps.push(now);
        return;
      }
      const waitTime = this.windowMs - (now - this.requestTimestamps[0]);
      this.#log(`Rate limit hit. Waiting ${waitTime}ms...`);
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }
  }

  async getToken() {
    if (this.hasValidToken()) {
      return this.token;
    }

    if (this.tokenFetchPromise) {
      this.#log("Token fetch already in progress, waiting...");
      return this.tokenFetchPromise;
    }

    this.#log("Fetching new token...");
    this.tokenFetchPromise = fetchToken()
      .then((res) => {
        this.token = res.token;
        this.tokenExpiry = Date.now() + res.expiresIn;
        this.#log("Got token:", this.token);
        return this.token;
      })
      .finally(() => {
        this.tokenFetchPromise = null;
      });

    return this.tokenFetchPromise;
  }

  async makeRequest(method, endpoint, data = null, options = {}) {
    let hasRetriedAuth = false;
    const retries = options.retry || 0;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const token = await this.getToken();
        await this.waitForRateLimit();
        this.#log(`${method} ${this.baseUrl}${endpoint} (attempt ${attempt + 1})`);
        const res = await mockAPI(token);
        return res;
      } catch (error) {
        if (error.status === 400 && !hasRetriedAuth) {
          this.#log("Auth failed (400). Clearing token and retrying...");
          hasRetriedAuth = true;
          this.token = null;
          this.tokenExpiry = null;
          attempt--;
          continue;
        }

        if (attempt === retries) {
          this.#log(`${method} ${endpoint} failed permanently:`, error.error);
          throw error;
        }

        const waitTime = Math.pow(2, attempt) * 200;
        this.#log(`Error (${error.error}). Retrying in ${waitTime}ms...`);
        await new Promise((resolve) => setTimeout(resolve, waitTime));
      }
    }
  }

  get(endpoint, options = {}) {
    return this.makeRequest("GET", endpoint, null, options);
  }

  post(endpoint, data = null, options = {}) {
    return this.makeRequest("POST", endpoint, data, options);
  }

  put(endpoint, data = null, options = {}) {
    return this.makeRequest("PUT", endpoint, data, options);
  }

  delete(endpoint, options = {}) {
    return this.makeRequest("DELETE", endpoint, null, options);
  }
}

const apiClient = new APIClient("http://apiclient.com");
export default apiClient;
