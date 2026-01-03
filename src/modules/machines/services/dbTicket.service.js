const prisma = require("../../../shared/db/prisma");
const { DatabaseError } = require("../../../shared/utils/customError");
const ticketGenerator = require("../../tickets/services/ticket.generator");

/**
 * Saves sensor data, prediction history, and handles ticket lifecycle atomically.
 * Flow:
 * 1. Upsert Machine (Update latest sensor readings & classification).
 * 2. Log Prediction (If a forecast failure is detected).
 * 3. Handle Maintenance Mode (Archive tickets & Cleanup history).
 * 4. Generate/Update Ticket (If a failure is detected).
 * * @param {Object} sensorData - Normalized sensor data.
 * @param {Object} prediction - Prediction result containing classification, forecast, etc.
 * @returns {Promise<Object|null>} The created/updated ticket object or null.
 */
async function savePredictionData(sensorData, prediction) {
  const machineId = sensorData.machineId;
  console.log(
    `[DB-TRANSACTION] Starting save process for machine: ${machineId}`
  );

  try {
    // 1. Prepare Data & Logic Flags
    const currentStatus = prediction.classification || "No Failure";

    const hasForecastFailure =
      prediction.forecast &&
      prediction.forecast !== "No Failure" &&
      prediction.forecast !== null;

    const isMaintenance = currentStatus === "Maintenance";

    // Prepare payload once to adhere to DRY (Don't Repeat Yourself)
    const machinePayload = {
      type: sensorData.machineType,
      classification: currentStatus,
      airTemperature: Number(sensorData.airTemperature),
      processTemperature: Number(sensorData.processTemperature),
      torque: Number(sensorData.torque),
      rotationalSpeed:
        sensorData.rotationalSpeed != null
          ? Math.round(Number(sensorData.rotationalSpeed))
          : null,
      toolWear:
        sensorData.toolWear != null
          ? Math.round(Number(sensorData.toolWear))
          : null,
      sensorTimestamp: sensorData.timestamp,
    };

    // 2. Execute Atomic Transaction
    const result = await prisma.$transaction(
      async (tx) => {
        // --- A. Upsert Machine Status ---
        await tx.machine.upsert({
          where: { id: machineId },
          update: machinePayload,
          create: {
            id: machineId,
            ...machinePayload,
          },
        });

        // --- B. Update Prediction Data ---
        if (hasForecastFailure) {
          await tx.prediction.upsert({
            where: { machineId: machineId }, // Syarat: machineId harus @unique di schema.prisma
            update: {
              classification: currentStatus,
              forecast: prediction.forecast,
              recommendation: prediction.recommendation,
              predictedAt: prediction.predictedAt || new Date(),
              forecastFailureTimestamp: prediction.forecastFailureTimestamp,
              countdown: prediction.countdown,
            },
            create: {
              machineId: machineId,
              classification: currentStatus,
              forecast: prediction.forecast,
              recommendation: prediction.recommendation,
              predictedAt: prediction.predictedAt || new Date(),
              forecastFailureTimestamp: prediction.forecastFailureTimestamp,
              countdown: prediction.countdown,
            },
          });
          console.log(
            `[DB-TRANSACTION] Prediction updated/replaced for ${machineId}`
          );
        } else {
          await tx.prediction.deleteMany({
            where: { machineId: machineId },
          });
        }

        // --- C. Handle Maintenance Mode ---
        if (isMaintenance) {
          console.log(
            `[DB-TRANSACTION] Maintenance detected for ${machineId}. Archiving tickets...`
          );

          const openTickets = await tx.maintenanceTicket.findMany({
            where: { machineId, status: true },
          });

          if (openTickets.length > 0) {
            for (const ticket of openTickets) {
              await tx.ticketHistory.create({
                data: {
                  originalTicketId: ticket.id,
                  machineId: ticket.machineId,
                  title: ticket.title,
                  issue: ticket.issue,
                  priority: ticket.priority,
                  status: false,
                  createdAt: ticket.createdAt,
                  closedAt: new Date(),
                },
              });
              await tx.maintenanceTicket.delete({ where: { id: ticket.id } });
            }
            console.log(
              `[DB-TRANSACTION] Archived ${openTickets.length} tickets.`
            );
          }

          // Cleanup previous prediction history to maintain a clean slate
          const deleted = await tx.prediction.deleteMany({
            where: { machineId },
          });
          console.log(
            `[DB-TRANSACTION] Cleared ${deleted.count} prediction logs.`
          );

          return null;
        }

        // --- D. Handle Ticket Generation ---
        // Pass empty object {} for rawPayload as it is removed from DB schema
        const newTicket = await ticketGenerator.createAutoTicketIfNeeded(
          tx,
          machineId,
          {},
          currentStatus,
          prediction.forecast,
          prediction.countdown
        );

        if (newTicket) {
          console.log(
            `[DB-TRANSACTION] Ticket created/updated: ${newTicket.id}`
          );
        }

        return newTicket;
      },
      { timeout: 50000 }
    );

    return result;
  } catch (error) {
    console.error(
      `[DB-TRANSACTION] Error processing ${machineId}:`,
      error.message
    );

    if (error.code?.startsWith("P")) {
      throw new DatabaseError("Failed to save prediction data", error);
    }
    throw error;
  }
}

module.exports = { savePredictionData };
