const { callMlApiFullRequest } = require("../providers/mlApi.provider");
const { parseMLResponse } = require("../utils/payload.mapper");
const { savePredictionData } = require("./dbTicket.service");
const { setPredictionToRedis } = require("./cache.helper");
const { ValidationError } = require("../../../shared/utils/customError");
const { formatResponse } = require("./dataAccess.service");

async function predictAllMachines(machineIds = null) {
  try {
    console.log(`[ML] Batch update started (Full Request)`);
    const mlResponse = await callMlApiFullRequest();
    let machinesData = [];
    if (Array.isArray(mlResponse)) machinesData = mlResponse;
    else if (mlResponse?.data) machinesData = mlResponse.data;
    else if (mlResponse?.machines) machinesData = mlResponse.machines;
    else if (typeof mlResponse === "object") machinesData = [mlResponse];
    if (!machinesData.length)
      throw new ValidationError("ML API returned empty data");
    const processedResults = [];
    const DELAY_MS = 50;
    for (let index = 0; index < machinesData.length; index++) {
      if (index > 0) await new Promise((r) => setTimeout(r, DELAY_MS));
      try {
        const { sensorData, prediction } = parseMLResponse(machinesData[index]);
        const createdTicket = await savePredictionData(sensorData, prediction);
        const formatted = formatResponse(sensorData, prediction, createdTicket);
        await setPredictionToRedis(sensorData.machineId, formatted).catch(() => {});
        processedResults.push({ machineId: sensorData.machineId, success: true });
      } catch (err) {
        processedResults.push({ success: false, error: err.message });
      }
    }
    return processedResults;
  } catch (error) {
    throw error;
  }
}

module.exports = { predictAllMachines };