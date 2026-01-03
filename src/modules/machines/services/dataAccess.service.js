const prisma = require("../../../shared/db/prisma");
const {
  DatabaseError,
  NotFoundError,
} = require("../../../shared/utils/customError");

/**
 * Formats standard API response.
 * - Normalizes "Unknown" status to "No Failure".
 * - Detects Maintenance mode from explicit status or zero-value sensor data.
 * - Conditionally includes 'predicted' object only when a future failure is forecast.
 * * @param {Object} sensorData - Raw sensor data
 * @param {Object} predictionData - ML prediction results (normalized)
 * @param {Object|null} newTicket - Associated ticket info
 */
function formatResponse(sensorData, predictionData, newTicket = null) {
  let currentStatus =
    sensorData.classification || predictionData.classification || "No Failure";

  const isZeroData =
    Number(sensorData?.airTemperature) === 0 &&
    Number(sensorData?.rotationalSpeed) === 0 &&
    Number(sensorData?.torque) === 0;

  if (isZeroData) {
    currentStatus = "Maintenance";
  }

  const isMaintenance = currentStatus === "Maintenance";

  const sensor = {
    type: sensorData?.machineType || "unknown",
    airTemperature: isMaintenance ? 0 : sensorData?.airTemperature ?? null,
    processTemperature: isMaintenance
      ? 0
      : sensorData?.processTemperature ?? null,
    rotationalSpeed: isMaintenance ? 0 : sensorData?.rotationalSpeed ?? null,
    torque: isMaintenance ? 0 : sensorData?.torque ?? null,
    toolWear: isMaintenance ? 0 : sensorData?.toolWear ?? null,
    timestamp: sensorData?.timestamp || null,
    classification: currentStatus,
  };

  const hasRealForecast =
    !isMaintenance &&
    predictionData?.forecast &&
    predictionData.forecast !== "No Failure";

  let predictedObj = undefined;

  if (hasRealForecast) {
    predictedObj = {
      forecast: predictionData.forecast,
      recommendation: predictionData.recommendation || "-",
      predictedAt: predictionData.predictedAt || null,
      timestamp: predictionData.forecastFailureTimestamp || null,
      countdown: predictionData.countdown || null,
    };
  }

  let ticketInfo = undefined;
  if (newTicket) {
    ticketInfo = {
      id: newTicket.id,
      title: newTicket.title,
      priority: newTicket.priority,
      isNew: true,
    };
  }

  return {
    machineId: sensorData.machineId,
    sensorData: sensor,
    predicted: predictedObj,
    ticket: ticketInfo,
  };
}

/**
 * Mengambil semua data mesin beserta prediksi dan tiket terbaru untuk Dashboard.
 */
async function getAllMachinesFullData(limit = 50, offset = 0) {
  try {
    const total = await prisma.machine.count();
    const machines = await prisma.machine.findMany({
      skip: offset,
      take: limit,
      orderBy: { id: "asc" },
      include: {
        predictions: { orderBy: { predictedAt: "desc" }, take: 1 },
        tickets: {
          orderBy: [{ expectedFailureAt: "asc" }, { createdAt: "desc" }],
          take: 1, // Ambil 1 tiket aktif paling relevan saja untuk list view
          where: { status: true }, // Hanya ambil tiket yang OPEN untuk dashboard utama
        },
      },
    });

    const formattedMachines = machines.map((machine) => {
      const latestPrediction = machine.predictions?.[0];

      const sensorStruct = {
        machineId: machine.id,
        machineType: machine.type,
        airTemperature: machine.airTemperature,
        processTemperature: machine.processTemperature,
        rotationalSpeed: machine.rotationalSpeed,
        torque: machine.torque,
        toolWear: machine.toolWear,
        timestamp: machine.sensorTimestamp,
        classification: machine.classification,
      };

      const predictStruct = {
        prediction: latestPrediction?.prediction, // Biarkan raw, nanti dihandle formatResponse
        forecast: latestPrediction?.forecast,
        recommendation: latestPrediction?.recommendation,
        predictedAt: latestPrediction?.predictedAt,
        forecastFailureTimestamp: latestPrediction?.forecastFailureTimestamp,
        countdown: latestPrediction?.countdown,
      };

      // Pass ticket pertama (jika ada)
      const activeTicket = machine.tickets?.[0] || null;

      return formatResponse(sensorStruct, predictStruct, activeTicket);
    });

    return { data: formattedMachines, total };
  } catch (error) {
    throw new DatabaseError("Failed to fetch machines data", error);
  }
}

/**
 * Mengambil detail satu mesin spesifik
 */
async function getMachineById(machineId) {
  try {
    const machine = await prisma.machine.findUnique({
      where: { id: machineId },
      include: {
        predictions: { orderBy: { predictedAt: "desc" }, take: 1 },
        tickets: {
          orderBy: { createdAt: "desc" },
          take: 5, // Untuk detail, ambil history tiket lebih banyak
        },
      },
    });

    if (!machine) throw new NotFoundError(`Machine ${machineId} not found`);

    const latestPrediction = machine.predictions?.[0];

    const sensorStruct = {
      machineId: machine.id,
      machineType: machine.type,
      airTemperature: machine.airTemperature,
      processTemperature: machine.processTemperature,
      rotationalSpeed: machine.rotationalSpeed,
      torque: machine.torque,
      toolWear: machine.toolWear,
      timestamp: machine.sensorTimestamp,
      classification: machine.classification,
    };

    const predictStruct = {
      prediction: latestPrediction?.prediction,
      forecast: latestPrediction?.forecast,
      recommendation: latestPrediction?.recommendation,
      predictedAt: latestPrediction?.predictedAt,
      forecastFailureTimestamp: latestPrediction?.forecastFailureTimestamp,
      countdown: latestPrediction?.countdown,
    };

    // Ambil tiket aktif terbaru untuk ditampilkan di status utama
    const activeTicket =
      machine.tickets?.find((t) => t.status === true) || null;

    // Return format response, tapi sertakan juga history tiket di luar format standar jika perlu
    const formatted = formatResponse(sensorStruct, predictStruct, activeTicket);

    return formatted;
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    throw new DatabaseError(`Failed to get machine ${machineId}`, error);
  }
}

module.exports = { formatResponse, getAllMachinesFullData, getMachineById };
