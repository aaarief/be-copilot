// src/modules/machines/machines.controller.js
/**
 * Machines Controller
 * Handle request HTTP terkait data mesin dan trigger prediksi.
 */

const predictionService = require("./services/prediction.service");
const { ValidationError, NotFoundError } = require("../../shared/utils/customError");

/**
 * GET /machines
 * Ambil SEMUA data (Machine + Sensor + Predictions) untuk Dashboard.
 * Support pagination (limit, offset).
 */
async function getMachines(req, res, next) {
  try {
    const { limit = "50", offset = "0" } = req.validated.query;

    const parsedLimit = Math.min(parseInt(limit) || 50, 500); // Max 500
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    console.log(
      `[SENSOR] Fetching machines: limit=${parsedLimit}, offset=${parsedOffset}`
    );

    const result = await predictionService.getAllMachinesFullData(
      parsedLimit,
      parsedOffset
    );

    res.status(200).json({
      success: true,
      data: {
        machines: result.data,
        total: result.total,
        limit: parsedLimit,
        offset: parsedOffset,
      },
      message: "Machines data fetched successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /machines/:machineId
 * Ambil data 1 mesin spesifik dengan latest sensor data & prediction.
 */
async function getMachineById(req, res, next) {
  try {
    const { machineId } = req.validated.params;

    console.log(`[SENSOR] Fetching machine data for: ${machineId}`);

    const result = await predictionService.getMachineById(machineId);

    res.status(200).json({
      success: true,
      data: result,
      message: "Machine data fetched successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /machines
 * Trigger ML prediction for ALL machines (Batch).
 * Mengambil data dari endpoint /full-request ML API.
 */
async function postPredictAll(req, res, next) {
  try {
    console.log(`[SENSOR] Calling full-request ML API for all machines`);

    const results = await predictionService.predictAllMachines();

    res.status(200).json({
      success: true,
      data: results,
      message: "Batch predictions completed successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /machines/:machineId
 * Trigger ML prediction untuk 1 mesin spesifik.
 */
async function postPredict(req, res, next) {
  try {
    const { machineId } = req.validated.params;

    console.log(`[SENSOR] Calling predictAnomaly for machine: ${machineId}`);

    const result = await predictionService.predictAnomaly(machineId);

    res.status(200).json({
      success: true,
      data: result,
      message: "Prediction completed successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getMachines,
  getMachineById,
  postPredictAll,
  postPredict,
};