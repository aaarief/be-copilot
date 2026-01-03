/**
 * Ticket Generator Service
 * Fokus: Logika Bisnis, Perhitungan Prioritas, dan Manajemen Database untuk Tiket Otomatis.
 */

const agenticAI = require("./ticket.ai");

/**
 * Menentukan tingkat prioritas tiket berdasarkan waktu sisa dan tipe kerusakan.
 * @param {string} currentFailure - Status kerusakan saat ini.
 * @param {string} forecastFailure - Prediksi kerusakan di masa depan.
 * @param {Date|null} expectedDate - Tanggal prediksi kerusakan.
 * @returns {string} Tingkat prioritas (URGENT | HIGH | MEDIUM | LOW).
 */
function determinePriority(currentFailure, forecastFailure, expectedDate) {
  if (currentFailure === "Maintenance") return "LOW";

  // Logic berbasis waktu (Countdown)
  if (expectedDate) {
    const now = new Date();
    const hoursUntil = (expectedDate - now) / (1000 * 60 * 60);

    if (hoursUntil <= 24) return "URGENT";
    if (hoursUntil <= 72) return "HIGH";
  }

  // Fallback: Logic berbasis Tipe Kerusakan Kritikal
  const criticalFailures = [
    "Power Failure",
    "Heat Dissipation Failure",
    "Overstrain Failure",
  ];

  if (
    criticalFailures.includes(currentFailure) ||
    criticalFailures.includes(forecastFailure)
  ) {
    return "HIGH";
  }

  return "MEDIUM";
}

/**
 * Membuat tiket otomatis jika kondisi memenuhi syarat dan belum ada tiket terbuka.
 * @param {Object} tx - Prisma Transaction Client.
 * @param {string} machineId - ID Mesin.
 * @param {Object} sensorData - Data sensor (untuk konteks AI).
 * @param {string} currentFailure - Klasifikasi saat ini.
 * @param {string} forecastFailure - Prediksi kerusakan.
 * @param {number|null} countdownHours - Sisa waktu dalam jam (opsional).
 */
async function createAutoTicketIfNeeded(
  tx,
  machineId,
  sensorData,
  currentFailure,
  forecastFailure,
  countdownHours = null
) {
  try {
    // 1. Filter Logic: Pastikan ini kerusakan nyata atau prediksi valid
    const isMaintenance = currentFailure === "Maintenance";
    const isForecastIssue =
      forecastFailure &&
      forecastFailure !== "No Failure" &&
      forecastFailure !== "Maintenance";

    const isRealFailure =
      (currentFailure !== "No Failure" && !isMaintenance) ||
      (isForecastIssue && !isMaintenance);

    if (!isRealFailure) return null;

    // 2. Cek Duplikasi: Jangan buat baru jika masih ada tiket OPEN
    const existingTicket = await tx.maintenanceTicket.findFirst({
      where: {
        machineId,
        status: true,
      },
    });

    if (existingTicket) return null;

    // 3. Hitung Tanggal Prediksi (Expected Failure At)
    let expectedDate = null;
    if (countdownHours !== null && !isNaN(countdownHours)) {
      expectedDate = new Date(Date.now() + countdownHours * 60 * 60 * 1000);
    }

    // 4. Generate Konten via AI
    // Kita kirim sensorData yang sudah bersih ke AI
    const draft = await agenticAI.generateTicketContent(machineId, sensorData, {
      forecast: forecastFailure,
      recommendation: `Potential ${forecastFailure}`,
      predictedAt: expectedDate,
    });

    // 5. Hitung Prioritas (Hard Logic)
    const finalPriority = determinePriority(
      currentFailure,
      forecastFailure,
      expectedDate
    );

    // 6. Simpan Tiket ke Database
    const newTicket = await tx.maintenanceTicket.create({
      data: {
        machineId,
        title: draft.title,
        issue: draft.issue,
        priority: finalPriority,
        status: true,
        expectedFailureAt: expectedDate,
        createdAt: new Date(),
      },
    });

    return newTicket;
  } catch (error) {
    console.error(`[TICKET] Failed to create ticket: ${error.message}`);
    return null;
  }
}

module.exports = {
  createAutoTicketIfNeeded,
};
