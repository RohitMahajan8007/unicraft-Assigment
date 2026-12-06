const BLOCKED_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

function isPrivateIpv4(hostname) {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

/**
 * Validates and normalizes a raw URL string for HTTP/HTTPS scraping.
 */
export function normalizeAndValidateUrl(rawInput) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: null, error: 'Empty URL provided' };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, normalizedUrl: null, error: 'URL must not contain whitespace' };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalizedUrl: null,
        error: `Unsupported protocol: ${parsed.protocol}`,
      };
    }

    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.')) {
      return {
        valid: false,
        normalizedUrl: null,
        error: 'Hostname must include a valid domain suffix',
      };
    }

    if (BLOCKED_HOSTNAMES.has(host) || isPrivateIpv4(host)) {
      return {
        valid: false,
        normalizedUrl: null,
        error: 'Local/private network addresses are blocked',
      };
    }

    parsed.hash = '';
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, normalizedUrl: null, error: 'Invalid URL syntax' };
  }
}

/**
 * Checks URL format and live HTTP reachability (HEAD with GET fallback).
 */
export async function checkUrlReachability(rawUrl, timeoutMs = 8000) {
  const parsed = normalizeAndValidateUrl(rawUrl);
  if (!parsed.valid || !parsed.normalizedUrl) {
    return {
      raw: rawUrl,
      normalizedUrl: null,
      validFormat: false,
      reachable: false,
      error: parsed.error || 'Invalid URL',
    };
  }

  const url = parsed.normalizedUrl;
  const startedAt = Date.now();
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  };

  const tryRequest = async (method) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        method,
        headers,
        redirect: 'follow',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let response = await tryRequest('HEAD');
    if ([403, 405, 501].includes(response.status)) {
      response = await tryRequest('GET');
    }

    const latencyMs = Date.now() - startedAt;
    const reachable = response.status >= 200 && response.status < 400;
    return {
      raw: rawUrl,
      normalizedUrl: response.url || url,
      validFormat: true,
      reachable,
      statusCode: response.status,
      latencyMs,
      error: reachable ? undefined : `HTTP status ${response.status}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Timeout after ${timeoutMs}ms`
          : err.message
        : 'Network request failed';
    return {
      raw: rawUrl,
      normalizedUrl: url,
      validFormat: true,
      reachable: false,
      latencyMs,
      error: message,
    };
  }
}

export function extractRootDomain(urlString) {
  try {
    return new URL(urlString).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return String(urlString || '');
  }
}
