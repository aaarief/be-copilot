// src/controllers/ticketController.js
/**
 * Ticket Controller
 * Handle maintenance ticket endpoints
 */

const ticketService = require("./services/ticket.crud");

/**
 * GET /tickets
 * Get all maintenance tickets with optional filtering
 */
async function getAllTickets(req, res, next) {
  try {
    const {
      limit = "50",
      offset = "0",
      machineId,
      status,
      priority,
    } = req.validated.query;

    console.log(
      `[TICKET] Fetching tickets: limit=${limit}, offset=${offset}, machineId=${
        machineId || "all"
      }`
    );

    const result = await ticketService.getAllTickets({
      limit,
      offset,
      machineId,
      status,
      priority,
    });

    res.status(200).json({
      success: true,
      data: result.tickets,
      pagination: {
        total: result.total,
        limit: result.limit,
        offset: result.offset,
      },
      message: "Tickets retrieved successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /tickets/:ticketId
 * Get ticket by ID
 */
async function getTicketById(req, res, next) {
  try {
    const { ticketId } = req.validated.params;

    console.log(`[TICKET] Fetching ticket #${ticketId}`);

    const ticket = await ticketService.getTicketById(parseInt(ticketId));

    res.status(200).json({
      success: true,
      data: ticket,
      message: "Ticket retrieved successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /tickets/:ticketId/status
 * Update ticket status
 */
async function updateTicketStatus(req, res, next) {
  try {
    const { ticketId } = req.validated.params;
    const { status } = req.validated.body;

    console.log(
      `[TICKET] Updating ticket #${ticketId} status to ${
        status ? "opened" : "closed"
      }`
    );

    const ticket = await ticketService.updateTicketStatus(
      parseInt(ticketId),
      status
    );

    res.status(200).json({
      success: true,
      data: ticket,
      message: "Ticket status updated successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /tickets/history
 * Get all archived/closed tickets
 */
async function getTicketHistory(req, res, next) {
  try {
    const { limit = "50", offset = "0", machineId } = req.validated.query || req.query;

    console.log(`[TICKET] Fetching HISTORY: limit=${limit}, machineId=${machineId || "all"}`);

    const result = await ticketService.getTicketHistory({
      limit,
      offset,
      machineId,
    });

    res.status(200).json({
      success: true,
      data: result.tickets,
      pagination: {
        total: result.total,
        limit: parseInt(limit),
        offset: parseInt(offset),
      },
      message: "Ticket history retrieved successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /tickets/history/:historyId
 * Get specific archived ticket detail
 */
async function getHistoryById(req, res, next) {
  try {
    // Asumsi route parameter namanya :historyId
    const { historyId } = req.params; 

    console.log(`[TICKET] Fetching HISTORY detail #${historyId}`);

    const ticket = await ticketService.getHistoryById(parseInt(historyId));

    res.status(200).json({
      success: true,
      data: ticket,
      message: "Archived ticket details retrieved successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllTickets,
  getTicketById,
  updateTicketStatus,
  getTicketHistory,
  getHistoryById,
};
