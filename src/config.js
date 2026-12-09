import path from 'node:path';

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function bool(v, def) {
  if (v === undefined || v === '') return def;
  return v === '1' || v === 'true' || v === 'yes';
}

function validateSessionSecret(secret, isProd) {
  if (!secret) return 'dev-secret-not-for-production-change-in-production';
  if (secret.length < 32) {
    const msg = 'SESSION_SECRET must be at least 32 characters (use: openssl rand -hex 32)';
    if (isProd) throw new Error(msg);
    console.warn('⚠️  ' + msg);
  }
  return secret;
}

export const config = {
  isProd,
  port: Number(env.PORT) || 8080,
  baseUrl: (env.BASE_URL || `http://localhost:${Number(env.PORT) || 8080}`).replace(/\/+$/, ''),
  dbDriver: env.DB_DRIVER || 'json',
  dataDir: path.resolve(env.DATA_DIR || './data'),
  dbStrict: bool(env.DB_STRICT, !isProd),
  sessionSecret: validateSessionSecret(env.SESSION_SECRET, isProd),
  cookieSecure: bool(env.COOKIE_SECURE, isProd), // default true in production
  trustProxy: Number(env.TRUST_PROXY) || 0,
  adminEmail: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD || '',
  appName: env.APP_NAME || 'Adtrak',
  logClicks: bool(env.LOG_CLICKS, true),

  // Event bus between the collector and the database: direct (in-process batching) | kafka
  busDriver: env.BUS_DRIVER || 'direct',
  busFlushMs: Number(env.BUS_FLUSH_MS) || 500,
  busBatch: Number(env.BUS_BATCH) || 500,
  // BUS_DRIVER=kafka: the web process only produces; run worker.js to consume. Set CONSUME_IN_WEB=1 to consume in the web process too.
  consumeInWeb: bool(env.CONSUME_IN_WEB, (env.BUS_DRIVER || 'direct') !== 'kafka'),
  kafka: {
    brokers: (env.KAFKA_BROKERS || 'localhost:9092').split(',').map((s) => s.trim()).filter(Boolean),
    clientId: env.KAFKA_CLIENT_ID || 'adtrak',
    topic: env.KAFKA_TOPIC || 'adtrak.events',
    groupId: env.KAFKA_GROUP || 'adtrak-ingest',
    ssl: bool(env.KAFKA_SSL, false),
    saslMechanism: env.KAFKA_SASL_MECHANISM || '', // plain | scram-sha-256 | scram-sha-512
    saslUsername: env.KAFKA_SASL_USERNAME || '',
    saslPassword: env.KAFKA_SASL_PASSWORD || '',
  },

  // db.bestoffers.biz-compatible raw CSV dumps /se/export and /pc/export (?code=). Empty = disabled.
  legacyReportCode: env.LEGACY_REPORT_CODE || '',

  // Website collector (/se/, /pc/): requests per IP per minute
  collectRatePerMin: Number(env.COLLECT_RATE_PER_MIN) || 120,

  // Redis for distributed rate limiting (optional, for horizontal scaling)
  redis: {
    url: env.REDIS_URL || '',
    enabled: !!env.REDIS_URL,
  },
};

export function assertProductionConfig() {
  if (!isProd) return;
  if (!config.sessionSecret || config.sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET (>=32 chars) is required when NODE_ENV=production. Generate with: openssl rand -hex 32');
  }
  if (!config.cookieSecure) {
    throw new Error('COOKIE_SECURE=true is required in production (cookies must be Secure)');
  }
  if (!config.baseUrl.startsWith('https://')) {
    throw new Error('BASE_URL must use https:// in production');
  }
  if (config.trustProxy < 1) {
    throw new Error('TRUST_PROXY must be >= 1 when behind a load balancer/proxy');
  }
  if (!config.adminEmail || !config.adminPassword) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in production');
  }
  if (config.adminPassword.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters in production');
  }
  if (config.dbDriver === 'json') {
    console.warn('⚠️  DB_DRIVER=json is not suitable for production. Use DB_DRIVER=firestore with proper indexes.');
  }
}
