// src/routes/index.js
const express = require("express");
const router = express.Router();

const sensorController = require("../modules/machines/machines.controller");
const agentController = require("../modules/agent/agent.controller");
const ticketController = require("../modules/tickets/tickets.controller");
const schedulerController = require("../modules/scheduler/scheduler.controller");

// --- MIDDLEWARE ---
const { validateRequest } = require("../shared/middleware/validator"); // Hanya fungsi validateRequest

// --- SCHEMAS (IMPORT DARI MODUL MASING-MASING) ---
// 1. Machines Schema
const {
  getMachinesSchema,
  getMachineByIdSchema,
  postPredictSchema,
  postMachineByIdSchema,
} = require("../modules/machines/machines.schema");

// 2. Agent Schema
const {
  chatWithAgentSchema,
  chatSessionIdSchema,
  getChatSessionsSchema,
} = require("../modules/agent/agent.schema");

// 3. Tickets Schema
const {
  getTicketsSchema,
  getTicketByIdSchema,
  updateTicketStatusSchema,
  getTicketHistorySchema,
  getHistoryDetailSchema,
} = require("../modules/tickets/tickets.schema");

// 4. Scheduler Schema
// (Asumsi Anda sudah memindahkan schema scheduler ke modulnya)
const {
  schedulerStatusSchema,
  schedulerTriggerSchema,
  schedulerStartSchema,
  schedulerStopSchema,
} = require("../modules/scheduler/scheduler.schema");

// ==========================================
// 1. MACHINES ENDPOINTS
// ==========================================

/**
 * GET /machines
 * Ambil SEMUA data (Machine + Sensor + Predictions) untuk Dashboard
 */
router.get(
  "/machines",
  validateRequest(getMachinesSchema),
  sensorController.getMachines
);

/**
 * GET /machines/:machineId
 * Ambil data 1 mesin spesifik dengan latest sensor data & predictions
 */
router.get(
  "/machines/:machineId",
  validateRequest(getMachineByIdSchema),
  sensorController.getMachineById
);

/**
 * POST /machines
 * Trigger ML API full-request endpoint untuk mendapatkan semua machines dari ML API
 * No body required - akan mengambil semua data dari ML API endpoint /full-request
 */
router.post(
  "/machines",
  validateRequest(postPredictSchema),
  sensorController.postPredictAll
);

/**
 * POST /machines/:machineId
 * Trigger ML API per-machine endpoint untuk 1 mesin spesifik & simpan data
 * Endpoint ML API: /predictive-maintenance/{machine_id}
 */
router.post(
  "/machines/:machineId",
  validateRequest(postMachineByIdSchema),
  sensorController.postPredict
);

// ==========================================
// 2. AGENT CHATBOT ENDPOINTS
// ==========================================

/**
 * GET /agent/chat/sessions
 * Ambil daftar semua sesi chat (Judul & ID) untuk Sidebar
 */
router.get(
  "/agent/chat/sessions",
  validateRequest(getChatSessionsSchema),
  agentController.getChatSessions
);

/**
 * POST /agent/chat
 * Start new chat session atau continue existing
 */
router.post(
  "/agent/chat",
  validateRequest(chatWithAgentSchema),
  agentController.chatWithAgent
);

/**
 * POST /agent/chat/:sessionId
 * Continue existing chat session
 */
router.post(
  "/agent/chat/:sessionId",
  validateRequest(chatWithAgentSchema),
  validateRequest(chatSessionIdSchema),
  agentController.chatWithAgent
);

/**
 * GET /agent/chat/:sessionId
 * Get chat history untuk session tertentu
 */
router.get(
  "/agent/chat/:sessionId",
  validateRequest(chatSessionIdSchema),
  agentController.getSessionHistory
);

// ==========================================
// 3. TICKETS ENDPOINTS
// ==========================================

/**
 * GET /tickets/history
 * Get all archived/closed tickets
 */
router.get(
  "/tickets/history",
  validateRequest(getTicketHistorySchema),
  ticketController.getTicketHistory
);

/**
 * GET /history/:historyId
 * Get ticket history detail by ID
 */
router.get(
  "/tickets/history/:historyId",
  validateRequest(getHistoryDetailSchema),
  ticketController.getHistoryById
);

/**
 * GET /tickets
 * Get all maintenance tickets dengan optional filtering
 */
router.get(
  "/tickets",
  validateRequest(getTicketsSchema),
  ticketController.getAllTickets
);

/**
 * GET /tickets/:ticketId
 * Get ticket by ID
 */
router.get(
  "/tickets/:ticketId",
  validateRequest(getTicketByIdSchema),
  ticketController.getTicketById
);

/**
 * PATCH /tickets/:ticketId/status
 * Update ticket status
 */
router.patch(
  "/tickets/:ticketId/status",
  validateRequest(updateTicketStatusSchema),
  ticketController.updateTicketStatus
);

// ==========================================
// 4. SCHEDULER ENDPOINTS
// ==========================================

router.get(
  "/scheduler/status",
  validateRequest(schedulerStatusSchema),
  schedulerController.getStatus
);
router.post(
  "/scheduler/trigger",
  validateRequest(schedulerTriggerSchema),
  schedulerController.triggerManual
);
router.post(
  "/scheduler/start",
  validateRequest(schedulerStartSchema),
  schedulerController.start
);
router.post(
  "/scheduler/stop",
  validateRequest(schedulerStopSchema),
  schedulerController.stop
);

// --- VERCEL CRON JOB ENDPOINT ---
router.post("/cron/update-machines", schedulerController.triggerCronUpdate);

module.exports = router;
