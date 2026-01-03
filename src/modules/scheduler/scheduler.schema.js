// src/modules/scheduler/scheduler.schema.js
const { z } = require("zod");

/**
 * GET /scheduler/status
 * Tidak memerlukan input parameter/body khusus.
 */
const schedulerStatusSchema = z.object({
  query: z.object({}).optional(),
});

/**
 * POST /scheduler/trigger
 * Trigger manual. Opsional: bisa mengirim list machineIds tertentu.
 */
const schedulerTriggerSchema = z.object({
  body: z.object({
    // Opsional: Jika ingin men-trigger update hanya untuk mesin tertentu
    machineIds: z
      .array(z.string())
      .optional()
      .describe("List ID Mesin spesifik untuk di-update (Opsional)"),
    
    // Opsional: Flag force (jika nanti dibutuhkan logic paksa jalan)
    force: z.boolean().optional().default(false),
  }).optional(),
});

/**
 * POST /scheduler/start
 * Menyalakan cron job.
 */
const schedulerStartSchema = z.object({
  body: z.object({}).optional(),
});

/**
 * POST /scheduler/stop
 * Mematikan cron job.
 */
const schedulerStopSchema = z.object({
  body: z.object({}).optional(),
});

module.exports = {
  schedulerStatusSchema,
  schedulerTriggerSchema,
  schedulerStartSchema,
  schedulerStopSchema,
};