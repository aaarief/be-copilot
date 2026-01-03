// src/modules/machines/utils/payload.mapper.js

/**
 * Payload Mapper
 * Orchestrator untuk normalisasi data dari ML API.
 */

const {
  ValidationError,
  ExternalServiceError,
} = require("../../../shared/utils/customError");
const { mlApiResponseSchema } = require("../machines.schema");

// Import Utility Modules
const { kelvinToCelsius } = require("../../../shared/utils/converter");
const { computeRiskScore } = require("./risk.calculator");
const { generateRecommendation } = require("./recommendation.generator");

/**
 * Parse dan validate ML API response
 * @param {Object} mlResponse - Raw response dari ML API
 * @returns {Object} Parsed dan normalized data { sensorData, prediction }
 */
function parseMLResponse(mlResponse) {
  try {
    let candidate = mlResponse;
    if (mlResponse && typeof mlResponse === "object") {
      if (mlResponse.success && mlResponse.data) candidate = mlResponse.data;

      if (candidate.sensorData && candidate.predictionResult) {
        const s = candidate.sensorData;
        const p = candidate.predictionResult;

        const toKelvinIfNeeded = (val) => {
          const n = Number(val);
          return n > 200 ? n : n + 273.15;
        };

        candidate = {
          "Machine ID": s.machineId || s.id,
          Type: s.type,
          "Air temperature [K]": toKelvinIfNeeded(s.airTemperature),
          "Process temperature [K]": toKelvinIfNeeded(s.processTemperature),
          "Rotational speed [rpm]": s.rotationalSpeed,
          "Torque [Nm]": s.torque,
          "Tool wear [min]": s.toolWear,
          "Predicted Failure Type": p.currentFailure || p.prediction,
          "Forecast Failure Type": p.forecast,
          "Forecast Failure Timestamp": p.predictedAt,
          "Forecast Failure Countdown": p.countdown,
          Timestamp: s.timestamp,
        };
      }
    }

    const validated = mlApiResponseSchema.parse(candidate);

    const airTempK = Number(validated["Air temperature [K]"]);
    const processTempK = Number(validated["Process temperature [K]"]);
    const rotationalSpeed = Number(validated["Rotational speed [rpm]"]);
    const torque = Number(validated["Torque [Nm]"]);
    const toolWear = Number(validated["Tool wear [min]"]);

    let predictedFailureType = validated["Predicted Failure Type"];

    // Auto-detect maintenance if all sensors are zero
    if (airTempK === 0 && rotationalSpeed === 0 && torque === 0) {
      predictedFailureType = "Maintenance";
    }

    // Default to 'No Failure' if null/empty
    if (!predictedFailureType || predictedFailureType.trim() === "") {
      predictedFailureType = "No Failure";
    }

    const isMaintenance = predictedFailureType === "Maintenance";

    let airTempC = 0.0,
      processTempC = 0.0;
    if (!isMaintenance && airTempK > 0) {
      airTempC = kelvinToCelsius(airTempK);
      processTempC = kelvinToCelsius(processTempK);
    }

    let sensorTimestamp = new Date();
    const rawTs = validated["Timestamp"] || validated["timestamp"];
    if (rawTs) {
      const parsed = Date.parse(rawTs.replace(" ", "T"));
      if (!isNaN(parsed)) sensorTimestamp = new Date(parsed);
    }

    const sensorData = {
      machineId: validated["Machine ID"],
      machineType: validated["Type"],
      airTemperature: isMaintenance ? 0.0 : Number(airTempC.toFixed(2)),
      processTemperature: isMaintenance ? 0.0 : Number(processTempC.toFixed(2)),
      rotationalSpeed: isMaintenance ? 0 : rotationalSpeed,
      torque: isMaintenance ? 0.0 : Number(torque.toFixed(2)),
      toolWear: isMaintenance ? 0 : toolWear,
      timestamp: sensorTimestamp,
    };

    let riskScore = 0;
    if (!isMaintenance) {
      riskScore = computeRiskScore(sensorData);
    }

    let forecastFailureType = "No Failure";
    if (isMaintenance) {
      forecastFailureType = null;
    } else if (
      validated["Forecast Failure Type"] &&
      validated["Forecast Failure Type"] !== "No Failure"
    ) {
      forecastFailureType = validated["Forecast Failure Type"];
    }

    const recommendation = generateRecommendation(
      forecastFailureType || "No Failure",
      riskScore,
      predictedFailureType
    );

    let predictedAt = new Date(sensorTimestamp);
    let countdownVal = null;

    const forecastTsRaw = validated["Forecast Failure Timestamp"];
    const forecastCountdownRaw = validated["Forecast Failure Countdown"];

    // PERBAIKAN DISINI: Cek undefined/null secara eksplisit
    if (forecastCountdownRaw !== undefined && forecastCountdownRaw !== null) {
      const s = String(forecastCountdownRaw).toLowerCase();

      // Cek jika isinya angka murni (termasuk 0)
      // Regex diperbaiki untuk menangkap angka saja atau angka + text
      const m = s.match(/(\d+)/);
      if (m) {
        countdownVal = parseInt(m[1], 10);
      }
    }

    // Hitung Timestamp
    if (forecastTsRaw) {
      const parsed = Date.parse(forecastTsRaw);
      if (!isNaN(parsed)) predictedAt = new Date(parsed);
    } else if (countdownVal !== null) {
      // Jika 0 jam, berarti predictedAt = sensorTimestamp (SEKARANG)
      predictedAt = new Date(
        sensorTimestamp.getTime() + countdownVal * 3600000
      );
    }

    return {
      sensorData,
      prediction: {
        machineId: validated["Machine ID"],
        classification: predictedFailureType,
        forecast: forecastFailureType,
        recommendation,
        forecastFailureTimestamp: predictedAt,
        countdown: countdownVal,
      },
    };
  } catch (error) {
    if (error.name === "ZodError") {
      throw new ValidationError("Invalid ML API response format", error.errors);
    }
    throw new ExternalServiceError("ML API", error);
  }
}

module.exports = { parseMLResponse };
