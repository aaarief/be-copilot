// src/modules/machines/utils/risk.calculator.js

/**
 * Hitung risk score berdasarkan sensor data dan baseline mesin
 * @param {Object} sensorData - Data sensor yang sudah dinormalisasi (Celsius, dsb)
 * @param {Object} machineTypeBaseline - Konfigurasi ambang batas (opsional)
 * @returns {number} Score 0-100
 */
function computeRiskScore(sensorData, machineTypeBaseline = {}) {
  const {
    airTemperature,
    processTemperature,
    toolWear,
    torque,
    rotationalSpeed,
  } = sensorData;

  const defaults = {
    tempDangerDelta: 15,
    expectedToolLife: 1000,
    maxTorque: 200,
    maxRpm: 3000,
  };

  const config = { ...defaults, ...machineTypeBaseline };

  // Normalize scores (0-1)
  // Catatan: Asumsi input temperature sudah dalam Celsius
  const tempDelta = Math.max(0, processTemperature - airTemperature);
  const tempScore = Math.min(1, tempDelta / config.tempDangerDelta);

  const wearScore = Math.min(1, toolWear / config.expectedToolLife);
  const torqueScore = Math.min(1, Math.abs(torque) / config.maxTorque);
  const rpmScore = Math.min(1, rotationalSpeed / config.maxRpm);

  // Weighted sum
  const score =
    tempScore * 0.35 + wearScore * 0.3 + torqueScore * 0.2 + rpmScore * 0.15;

  return Math.round(score * 100);
}

/**
 * Map risk score ke risk level (critical, high, medium, low)
 * @param {number} riskScore
 * @returns {string} Risk Level
 */
function mapRiskLevel(riskScore) {
  if (riskScore >= 85) return "critical";
  if (riskScore >= 60) return "high";
  if (riskScore >= 30) return "medium";
  return "low";
}

module.exports = { computeRiskScore, mapRiskLevel };