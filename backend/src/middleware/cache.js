// Lightweight in-memory TTL cache for MediCore ERP GET endpoints
const store = new Map();
const DEFAULT_TTL_MS = 120 * 1000; // 2 minutes

function getCache(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.payload;
}

function setCache(key, payload, ttlMs = DEFAULT_TTL_MS) {
  store.set(key, {
    payload,
    expiresAt: Date.now() + ttlMs
  });
}

function clearAllCache() {
  store.clear();
}

// Express middleware: serve cached JSON for GET requests under /api/v1
const responseCache = (req, res, next) => {
  if (req.method !== 'GET') return next();
  if (req.headers['x-bypass-cache'] === 'true') return next();

  // Never cache auth/me or audit logs
  if (req.originalUrl.startsWith('/api/v1/auth') || req.originalUrl.startsWith('/api/v1/audit')) {
    return next();
  }

  const key = req.originalUrl;
  const cached = getCache(key);
  if (cached) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(cached);
  }

  // Intercept res.json to store successful responses
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300 && body && body.success !== false) {
      setCache(key, body);
      res.setHeader('X-Cache', 'MISS');
    }
    return originalJson(body);
  };

  next();
};

// Express middleware: invalidate cache on successful write operations
const cacheInvalidator = (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    // AI read-only queries and auth login/logout don't mutate ERP tables
    const url = req.originalUrl;
    const isReadOnlyPost =
      url.startsWith('/api/v1/auth') ||
      url.startsWith('/api/v1/ai/analytics') ||
      url.startsWith('/api/v1/ai/chat');

    if (!isReadOnlyPost) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          clearAllCache();
        }
      });
    }
  }
  next();
};

module.exports = {
  responseCache,
  cacheInvalidator,
  clearAllCache,
  getCache,
  setCache
};
