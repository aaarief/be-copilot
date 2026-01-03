// src/lib/gemini.js
/**
 * Shared Gemini LLM Client
 * Centralized configuration for Google Generative AI
 */

const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const config = require("../../config");

/**
 * Membuat instance model Gemini dengan konfigurasi khusus
 * @param {number} temperature - Tingkat kreativitas (0.0 - 1.0). Default 0.2
 * @returns {ChatGoogleGenerativeAI} Instance LangChain
 */
function getGeminiModel(temperature = 0.2) {
  return new ChatGoogleGenerativeAI({
    model: "gemini-2.5-flash",
    temperature: temperature,
    apiKey: config.googleApiKey,
    maxRetries: 2, // Tambahan: Auto retry jika API Google sibuk
  });
}

module.exports = { getGeminiModel };