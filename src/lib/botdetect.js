/**
 * Bot detection for click tracking.
 * Flags suspected bot traffic without blocking (to avoid false positives).
 * Uses user-agent patterns, IP reputation (optional), and behavioral heuristics.
 */

// Known bot/crawler user-agent substrings (case-insensitive)
const BOT_UA_PATTERNS = [
  // Major crawlers
  'googlebot', 'bingbot', 'slurp', 'duckduckbot', 'baiduspider', 'yandexbot',
  'facebookexternalhit', 'twitterbot', 'linkedinbot', 'whatsapp', 'telegrambot',
  'applebot', 'ahrefsbot', 'semrushbot', 'mj12bot', 'dotbot', 'rogerbot',
  'screaming frog', 'sitebulb', 'lighthouse', 'pagespeed', 'pingdom',
  'uptimerobot', 'statuscake', 'newrelic', 'datadog', 'monitor',
  // Generic bot indicators
  'bot', 'crawl', 'spider', 'scraper', 'archiver', 'indexer',
  'headless', 'phantom', 'selenium', 'webdriver', 'puppeteer', 'playwright',
  'curl', 'wget', 'httpclient', 'python-requests', 'axios', 'faraday',
  'go-http-client', 'java/', 'okhttp', 'apache-httpclient',
  'postman', 'insomnia', 'hoppscotch',
  // Security scanners
  'nmap', 'masscan', 'zap', 'nikto', 'sqlmap', 'w3af', 'burp',
];

const BOT_RE = new RegExp(BOT_UA_PATTERNS.join('|'), 'i');

// Known good bots that we might want to allow/identify separately
const GOOD_BOT_PATTERNS = [
  'googlebot', 'bingbot', 'slurp', 'duckduckbot', 'baiduspider', 'yandexbot',
  'facebookexternalhit', 'twitterbot', 'linkedinbot',
];
const GOOD_BOT_RE = new RegExp(GOOD_BOT_PATTERNS.join('|'), 'i');

// Suspicious patterns that indicate automated traffic
const SUSPICIOUS_PATTERNS = [
  // No referrer + direct access to tracking URLs
  // Very old browser versions
  // Missing accept headers
];

/**
 * Analyze a request for bot-like characteristics.
 * Returns an object with detection results.
 */
export function detectBot(req) {
  const ua = req.get('user-agent') || '';
  const accept = req.get('accept') || '';
  const acceptLanguage = req.get('accept-language') || '';
  const acceptEncoding = req.get('accept-encoding') || '';
  const referer = req.get('referer') || '';
  const ip = req.ip || '';

  const results = {
    isBot: false,
    confidence: 'low', // 'low' | 'medium' | 'high'
    reasons: [],
    botType: null, // 'crawler' | 'scraper' | 'monitor' | 'security' | 'unknown'
    ua,
  };

  // 1. User-Agent pattern matching
  if (BOT_RE.test(ua)) {
    results.isBot = true;
    results.reasons.push('ua_pattern');
    if (GOOD_BOT_RE.test(ua)) {
      results.botType = 'crawler';
      results.confidence = 'high';
    } else if (/headless|phantom|selenium|webdriver|puppeteer|playwright/i.test(ua)) {
      results.botType = 'scraper';
      results.confidence = 'high';
    } else if (/curl|wget|httpclient|python-requests|axios|go-http-client|java\//i.test(ua)) {
      results.botType = 'scraper';
      results.confidence = 'medium';
    } else if (/pingdom|uptimerobot|statuscake|monitor/i.test(ua)) {
      results.botType = 'monitor';
      results.confidence = 'high';
    } else if (/nmap|masscan|zap|nikto|sqlmap|w3af|burp/i.test(ua)) {
      results.botType = 'security';
      results.confidence = 'high';
    } else {
      results.botType = 'unknown';
      results.confidence = 'medium';
    }
  }

  // 2. Missing standard browser headers
  if (!accept || accept === '*/*') {
    results.reasons.push('no_accept_header');
    if (!results.isBot) {
      results.isBot = true;
      results.confidence = 'low';
      results.botType = 'unknown';
    }
  }

  // 3. Missing accept-language (real browsers always send this)
  if (!acceptLanguage) {
    results.reasons.push('no_accept_language');
    if (!results.isBot) {
      results.isBot = true;
      results.confidence = 'low';
      results.botType = 'unknown';
    }
  }

  // 4. Missing accept-encoding (real browsers send gzip/deflate/br)
  if (!acceptEncoding) {
    results.reasons.push('no_accept_encoding');
  }

  // 5. Empty user-agent
  if (!ua) {
    results.isBot = true;
    results.reasons.push('empty_ua');
    results.confidence = 'high';
    results.botType = 'scraper';
  }

  // 6. Referrer analysis for tracking endpoints
  // Direct access to /click/ or /se/ without referrer can be suspicious
  // But we don't flag this alone as it breaks legitimate flows

  return results;
}

/**
 * Middleware that adds bot detection to request object.
 * Usage: app.use(botDetectionMiddleware);
 */
export function botDetectionMiddleware(req, res, next) {
  req.bot = detectBot(req);
  next();
}

/**
 * Check if an IP is in a known cloud/datacenter range.
 * Optional: integrate with a service like ipinfo.io or maintain a local list.
 */
export async function isDatacenterIP(ip) {
  // Placeholder for future integration with IP reputation services
  // Could use: ipinfo.io, ipapi.co, maxmind, or a local CIDR list
  return false;
}

/**
 * Get a simplified bot flag for storage (boolean).
 * Use this in click records.
 */
export function getBotFlag(req) {
  return detectBot(req).isBot;
}