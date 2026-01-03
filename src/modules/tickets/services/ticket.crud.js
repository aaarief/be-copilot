// src/services/ticketService.js
/**
 * Ticket Service
 * Business logic untuk maintenance tickets + History Archiving
 */

const prisma = require("../../../shared/db/prisma");
const {
  DatabaseError,
  NotFoundError,
} = require("../../../shared/utils/customError");

// ==========================================
// 1. GET TICKETS (ACTIVE & HISTORY)
// ==========================================

/**
 * Get all ACTIVE maintenance tickets
 * @param {Object} options - { limit, offset, machineId, status, priority }
 */
async function getAllTickets(options = {}) {
  try {
    const { limit = 50, offset = 0, machineId, status, priority } = options;
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 50, 1), 500);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    const where = {};
    if (machineId) where.machineId = machineId;
    if (typeof status === "boolean") where.status = status;
    if (priority) where.priority = priority;

    const total = await prisma.maintenanceTicket.count({ where });
    const tickets = await prisma.maintenanceTicket.findMany({
      where,
      skip: parsedOffset,
      take: parsedLimit,
      orderBy: [{ expectedFailureAt: "asc" }, { createdAt: "desc" }],
    });

    console.log(`[TICKET] Fetched ${tickets.length} active tickets`);
    return { tickets, total, limit: parsedLimit, offset: parsedOffset };
  } catch (error) {
    throw new DatabaseError("Failed to fetch tickets", error);
  }
}

/**
 * Get ticket by ID (Active only)
 */
async function getTicketById(ticketId) {
  try {
    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id: parseInt(ticketId) },
    });
    if (!ticket) throw new NotFoundError("Ticket not found in active list");
    return ticket;
  } catch (error) {
    throw error;
  }
}

/**
 * Updates a ticket status.
 * If status is set to false (Closed):
 * 1. Archives ticket to TicketHistory.
 * 2. Deletes active ticket.
 * 3. Clears associated prediction logs (Clean slate).
 * 4. Resets machine classification to 'No Failure'.
 * * @param {string|number} ticketId
 * @param {boolean} status - true (Open) or false (Closed)
 */
async function updateTicketStatus(ticketId, status) {
  try {
    if (typeof status !== "boolean") {
      throw new Error("Invalid status. Must be boolean");
    }

    const id = parseInt(ticketId);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Validate Ticket Existence
      const existingTicket = await tx.maintenanceTicket.findUnique({
        where: { id },
      });

      if (!existingTicket) throw new NotFoundError("Ticket not found");

      // Extract machineId for subsequent operations
      const { machineId } = existingTicket;

      // Skenario: Close Ticket (Archive & Cleanup)
      if (status === false) {
        console.log(
          `[TICKET] 📦 Archiving Ticket #${id} for Machine ${machineId}`
        );

        // A. Archive to History
        const archivedTicket = await tx.ticketHistory.create({
          data: {
            originalTicketId: existingTicket.id,
            machineId: machineId,
            title: existingTicket.title,
            issue: existingTicket.issue,
            priority: existingTicket.priority,
            status: false,
            createdAt: existingTicket.createdAt,
            closedAt: new Date(),
          },
        });

        // B. Delete Active Ticket
        await tx.maintenanceTicket.delete({ where: { id } });

        // C. Clear Prediction Logs (Reset Dashboard Metrics)
        const deletedPredictions = await tx.prediction.deleteMany({
          where: { machineId },
        });

        // // D. Reset Machine Classification to 'No Failure'
        // await tx.machine.update({
        //   where: { id: machineId },
        //   data: { classification: "Maintenance" },
        // });

        console.log(
          `[DB-TRANSACTION] Ticket #${id} closed. Cleared ${deletedPredictions.count} logs.`
        );

        return archivedTicket;
      }

      // Skenario: Re-open Ticket (Update Status only)
      return await tx.maintenanceTicket.update({
        where: { id },
        data: { status: true },
      });
    });

    return result;
  } catch (error) {
    if (error.code === "P2025")
      throw new NotFoundError("Ticket not found during update");
    throw new DatabaseError("Failed to update ticket status", error);
  }
}

/**
 * Get Ticket History (All/Filtered)
 * Mengambil data dari tabel arsip (tickets_history)
 */
async function getTicketHistory(options = {}) {
  try {
    const { limit = 50, offset = 0, machineId } = options;
    const where = {};

    // Filter by Machine ID
    if (machineId) where.machineId = machineId;

    const total = await prisma.ticketHistory.count({ where });
    const tickets = await prisma.ticketHistory.findMany({
      where,
      skip: parseInt(offset) || 0,
      take: parseInt(limit) || 50,
      orderBy: { closedAt: "desc" }, // Urutkan dari yang paling baru ditutup
    });

    return { tickets, total };
  } catch (error) {
    throw new DatabaseError("Failed to fetch ticket history", error);
  }
}

/**
 * Get History Ticket by ID
 * Mengambil detail 1 tiket arsip
 */
async function getHistoryById(historyId) {
  try {
    const ticket = await prisma.ticketHistory.findUnique({
      where: { id: parseInt(historyId) },
    });

    if (!ticket) {
      throw new NotFoundError("Archived ticket not found");
    }

    return ticket;
  } catch (error) {
    if (error.code === "P2025")
      throw new NotFoundError("Archived ticket not found");
    throw error;
  }
}

module.exports = {
  getAllTickets,
  getTicketById,
  updateTicketStatus,
  getTicketHistory,
  getHistoryById,
};
