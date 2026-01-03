// src/shared/utils/converter.js

const KELVIN_TO_CELSIUS_OFFSET = 273.15;

/**
 * Konversi Kelvin ke Celsius
 * @param {number} kelvin
 * @returns {number} Celsius
 */
function kelvinToCelsius(kelvin) {
  return Number(kelvin) - KELVIN_TO_CELSIUS_OFFSET;
}

module.exports = { kelvinToCelsius };