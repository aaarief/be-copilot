/**
 * Agentic AI Service
 * Fokus: Generative AI untuk konten tiket (Judul & Deskripsi).
 * Tugas: Menerima data sensor -> Menghasilkan Judul & Deskripsi yang human-readable.
 */

const { HumanMessage } = require("@langchain/core/messages");
const { getGeminiModel } = require("../../../shared/ai/gemini.factory");

// Gunakan temperatur rendah (0.2) agar output konsisten dan faktual
const llm = getGeminiModel(0.2);

/**
 * Generate konten tiket menggunakan Gemini.
 */
async function generateTicketContent(machineId, sensorData, prediction) {
  try {
    const { forecast, recommendation, predictedAt, countdown } = prediction;

    // 1. Pre-process Data (Agar prompt lebih bersih & hemat token)
    // Hitung delta suhu manual agar AI tidak perlu menghitung
    const airTemp = Number(sensorData["Air temperature [K]"] || sensorData.airTemperature || 0);
    const procTemp = Number(sensorData["Process temperature [K]"] || sensorData.processTemperature || 0);
    const deltaTemp = (procTemp - airTemp).toFixed(2);

    const contextSummary = {
      MachineID: machineId,
      Forecast: forecast,
      Countdown: countdown ? `${countdown} Jam` : "Tidak diketahui",
      PredictedDate: predictedAt,
      SensorMetrics: {
        AirTemp: airTemp.toFixed(1),
        ProcessTemp: procTemp.toFixed(1),
        DeltaTemp: `${deltaTemp} K`, // Highlight delta langsung ke AI
        RPM: sensorData["Rotational speed [rpm]"] || sensorData.rotationalSpeed,
        Torque: sensorData["Torque [Nm]"] || sensorData.torque,
        ToolWear: sensorData["Tool wear [min]"] || sensorData.toolWear,
      },
      SystemRecommendation: recommendation
    };

    // 2. Prompt Engineering
    const prompt = `
    PERAN: Asisten AI Predictive Maintenance.
    TUGAS: Buat konten tiket maintenance dalam Bahasa Indonesia yang profesional berdasarkan data mesin berikut.

    DATA MESIN:
    ${JSON.stringify(contextSummary, null, 2)}

    INSTRUKSI OUTPUT:
    Berikan output HANYA berupa raw JSON (tanpa markdown \`\`\`) dengan keys:
    1. "title": Judul ringkas (maks 10 kata). Jangan sebutkan Machine ID. Gunakan istilah teknis yang relevan.
    2. "issue": Deskripsi masalah (maks 4-5 kalimat). Harus mencakup:
       - Ringkasan forecast dan sisa waktu (countdown).
       - Sorot metrik kunci (terutama Delta Temp jika HDF, atau Tool Wear jika TWF).
       - Dampak operasional jika dibiarkan.
       - Tindakan teknis spesifik yang harus dilakukan teknisi.

    CONTOH FORMAT JSON:
    {"title": "Indikasi Overheating pada Komponen Rotasi", "issue": "..."}
    `;

    // 3. Invoke LLM
    const response = await llm.invoke([new HumanMessage(prompt)]);
    const content = response.content || "";

    // 4. Parse JSON Response
    let parsed = null;
    try {
      // Regex untuk membersihkan markdown block jika AI tetap membandel
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
    } catch (e) {
      throw new Error("JSON Parsing failed");
    }

    return {
      title: parsed.title || `[AUTO] ${forecast} Detected`,
      issue: parsed.issue || `Deteksi: ${forecast}. Rekomendasi: ${recommendation}.`,
    };

  } catch (error) {
    // 5. Fallback Mechanism (Penting jika Rate Limit / Error)
    console.warn(`[AGENTIC] Generation failed for ${machineId}:`, error.message);
    
    return {
      title: `[ALERT] ${prediction.forecast || "Anomaly Detected"}`,
      issue: `Sistem mendeteksi potensi ${prediction.forecast || "kegagalan"}. 
              Waktu prediksi: ${prediction.predictedAt || "-"}. 
              Rekomendasi Sistem: ${prediction.recommendation || "Periksa mesin segera."} 
              (Konten AI tidak tersedia).`,
    };
  }
}

module.exports = { generateTicketContent };