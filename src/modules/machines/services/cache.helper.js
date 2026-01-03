const redis = require("../../../shared/cache/redis");
const CACHE_TTL_SECONDS = 3300;
const inProgress = new Map();

async function getPredictionFromRedis(machineId) {
  try {
    const key = `ml_prediction:${machineId}`;
    const cachedData = await redis.get(key);
    if (cachedData) return JSON.parse(cachedData);
    return null;
  } catch (error) {
    console.warn(`[CACHE] Redis get error:`, error.message);
    return null;
  }
}

async function setPredictionToRedis(machineId, data) {
  try {
    const key = `ml_prediction:${machineId}`;
    await redis.set(key, JSON.stringify(data), "EX", CACHE_TTL_SECONDS);
    console.log(
      `[CACHE] SET - Redis ${machineId} (TTL: ${CACHE_TTL_SECONDS}s)`
    );
  } catch (error) {
    console.warn(`[CACHE] Redis set error:`, error.message);
  }
}

module.exports = {
  getPredictionFromRedis,
  setPredictionToRedis,
  CACHE_TTL_SECONDS,
  inProgress,
};