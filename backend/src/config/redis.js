const { createClient } = require('redis');
const logger = require('../utils/logger');
let redisClient = null;
const connectRedis = async () => {
  try {
    redisClient = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379', password: process.env.REDIS_PASSWORD || undefined });
    redisClient.on('error', err => logger.error('Redis Error:', err));
    redisClient.on('connect', () => logger.info('Redis connected'));
    await redisClient.connect();
    return redisClient;
  } catch (error) {
    logger.error('Redis connection failed:', error.message);
    logger.warn('Using in-memory fallback for Redis');
    return createInMemoryFallback();
  }
};
const createInMemoryFallback = () => {
  const store = new Map(); const expiries = new Map();
  const checkExpiry = (key) => { const exp = expiries.get(key); if (exp && Date.now() > exp) { store.delete(key); expiries.delete(key); return true; } return false; };
  return {
    get: async (key) => { if (checkExpiry(key)) return null; return store.get(key) || null; },
    set: async (key, value, options) => { store.set(key, value); if (options && options.EX) expiries.set(key, Date.now() + options.EX * 1000); return 'OK'; },
    del: async (key) => { store.delete(key); expiries.delete(key); return 1; },
    incr: async (key) => { const val = parseInt(store.get(key) || '0') + 1; store.set(key, String(val)); return val; },
    expire: async (key, seconds) => { expiries.set(key, Date.now() + seconds * 1000); return 1; },
    exists: async (key) => { if (checkExpiry(key)) return 0; return store.has(key) ? 1 : 0; },
    ttl: async (key) => { const exp = expiries.get(key); if (!exp) return -1; const remaining = Math.floor((exp - Date.now()) / 1000); return remaining > 0 ? remaining : -2; },
  };
};
const getRedis = () => redisClient;
module.exports = { connectRedis, getRedis };
