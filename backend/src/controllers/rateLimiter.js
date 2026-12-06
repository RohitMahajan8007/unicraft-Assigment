const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
];

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Domain-aware rate limiter with human-like delay jitter, User-Agent rotation, and proxy rotation.
 */
export class RateLimiter {
  constructor(baseDelayMs = 800, proxies = []) {
    this.baseDelayMs = Math.max(0, Number(baseDelayMs) || 0);
    this.proxies = (Array.isArray(proxies) ? proxies : [])
      .map((p) => String(p).trim())
      .filter(Boolean);
    this.lastRequestByDomain = new Map();
    this.uaIndex = 0;
    this.proxyIndex = 0;
  }

  async waitForDomain(url) {
    if (this.baseDelayMs <= 0) return;
    let domain = 'global';
    try {
      domain = new URL(url).hostname.toLowerCase();
    } catch {
      // Fallback to global delay bucket
    }

    const now = Date.now();
    const last = this.lastRequestByDomain.get(domain) ?? 0;
    const jitter = Math.floor(this.baseDelayMs * (0.75 + Math.random() * 0.5));
    const waitMs = last + jitter - now;
    if (waitMs > 0) {
      await sleep(waitMs);
    }
    this.lastRequestByDomain.set(domain, Date.now());
  }

  nextUserAgent() {
    const ua = USER_AGENTS[this.uaIndex % USER_AGENTS.length];
    this.uaIndex += 1;
    return ua;
  }

  nextProxy() {
    if (this.proxies.length === 0) return undefined;
    const proxy = this.proxies[this.proxyIndex % this.proxies.length];
    this.proxyIndex += 1;
    return proxy;
  }
}
