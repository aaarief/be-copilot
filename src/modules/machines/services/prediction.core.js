const { getPredictionFromRedis, setPredictionToRedis, inProgress } = require("./cache.helper");
const { parseMLResponse } = require("../utils/payload.mapper");
const { savePredictionData } = require("./dbTicket.service");
const { formatResponse } = require("./dataAccess.service");

async function predictAnomaly(machineId) {
  try {
    const redisCache = await getPredictionFromRedis(machineId);
    if (redisCache) return redisCache;
    if (inProgress.has(machineId)) return inProgress.get(machineId);
    const promise = processNewPrediction(machineId);
    inProgress.set(machineId, promise);
    return await promise;
  } catch (error) {
    throw error;
  } finally {
    inProgress.delete(machineId);
  }
}

async function processNewPrediction(machineId) {
  try {
    const { callMlApi } = require("../providers/mlApi.provider");
    const startTime = Date.now();
    const mlResponse = await callMlApi(machineId);
    console.log(`[ML] API latency: ${Date.now() - startTime}ms`);
    const { sensorData, prediction } = parseMLResponse(mlResponse);
    const createdTicket = await savePredictionData(sensorData, prediction);
    const formatted = formatResponse(sensorData, prediction, createdTicket);
    await setPredictionToRedis(machineId, formatted);
    return formatted;
  } catch (error) {
    throw error;
  } finally {
    inProgress.delete(machineId);
  }
}

module.exports = { predictAnomaly, processNewPrediction };