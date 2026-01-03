// src/modules/machines/utils/recommendation.generator.js

/**
 * Generate rekomendasi teks berdasarkan failure type dan risk score
 * @param {string} forecastFailureType - Tipe kegagalan yang diprediksi
 * @param {number} riskScore - Skor risiko (0-100)
 * @param {string|null} predictedFailureType - Tipe kegagalan saat ini (Current)
 * @returns {string} Rekomendasi teks
 */
function generateRecommendation(
  forecastFailureType,
  riskScore,
  predictedFailureType = null
) {
  const recommendations = {
    "No Failure": "Operasi normal. Monitor terus performa mesin.",
    Maintenance:
      "Mesin sedang dalam maintenance. Tunggu hingga proses maintenance selesai.",
    "Power Failure":
      "Risiko power failure terdeteksi. Periksa sistem power supply dan kabel. Siapkan backup power.",
    "Tool Wear Failure":
      "Tool wear tinggi. Lakukan penggantian tool segera untuk mencegah kerusakan.",
    "Overstrain Failure":
      "Beban kerja berlebihan. Kurangi load atau tingkatkan maintenance frequency.",
    "Heat Dissipation Failure":
      "Masalah pendinginan. Periksa sistem cooling dan ventilasi. Bersihkan filter.",
    "Random Failures":
      "Ada indikasi random failure. Lakukan inspeksi lengkap dan diagnostik.",
  };

  // 1. Prioritas Utama: Jika status saat ini Maintenance
  if (predictedFailureType === "Maintenance") {
    return recommendations["Maintenance"];
  }

  // 2. Ambil base recommendation dari forecast
  let baseRecommendation =
    recommendations[forecastFailureType] ||
    "Lakukan inspeksi dan maintenance rutin.";

  // 3. Tambahkan Urgency berdasarkan Risk Score (hanya jika bukan maintenance)
  if (riskScore >= 85) {
    baseRecommendation +=
      " URGENT: Jadwalkan inspeksi dalam 24 jam berikutnya.";
  } else if (riskScore >= 60) {
    baseRecommendation += " Priority: Rencanakan maintenance dalam 48-72 jam.";
  }

  return baseRecommendation;
}

module.exports = { generateRecommendation };