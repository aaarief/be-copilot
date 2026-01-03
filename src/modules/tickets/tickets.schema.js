const { z } = require("zod");

// Validator GET Active Tickets
const getTicketsSchema = z.object({
  query: z.object({
    limit: z.string().optional().refine(val => !val || !isNaN(parseInt(val)), "Limit harus angka"),
    offset: z.string().optional().refine(val => !val || !isNaN(parseInt(val)), "Offset harus angka"),
    machineId: z.string().optional(),
    status: z.preprocess((val) => {
        if (typeof val === "string") {
          const s = val.toLowerCase();
          if (s === "opened" || s === "open" || s === "true" || s === "1") return true;
          if (s === "closed" || s === "false" || s === "0") return false;
        }
        return val;
      }, z.boolean()).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  }),
});

// Validator GET Ticket By ID
const getTicketByIdSchema = z.object({
  params: z.object({
    ticketId: z.string().refine(val => !isNaN(parseInt(val)) && parseInt(val) > 0, "Ticket ID harus angka positif"),
  }),
});

// Validator PATCH Ticket Status
const updateTicketStatusSchema = z.object({
  params: z.object({
    ticketId: z.string().refine(val => !isNaN(parseInt(val)) && parseInt(val) > 0, "Ticket ID harus angka positif"),
  }),
  body: z.object({
    status: z.preprocess((val) => {
        if (typeof val === "string") {
          const s = val.toLowerCase();
          if (s === "opened" || s === "open" || s === "true" || s === "1") return true;
          if (s === "closed" || s === "false" || s === "0") return false;
        }
        return val;
      }, z.boolean()).describe("New status: true=open, false=closed"),
  }),
});

// Validator GET Ticket History
const getTicketHistorySchema = z.object({
  query: z.object({
    limit: z.string().optional().refine(val => !val || !isNaN(parseInt(val)), "Limit harus angka"),
    offset: z.string().optional().refine(val => !val || !isNaN(parseInt(val)), "Offset harus angka"),
    machineId: z.string().optional(),
  }),
});

// Validator GET History Detail
const getHistoryDetailSchema = z.object({
  params: z.object({
    historyId: z.string().refine(val => !isNaN(parseInt(val)) && parseInt(val) > 0, "History ID harus angka positif"),
  }),
});

module.exports = {
  getTicketsSchema,
  getTicketByIdSchema,
  updateTicketStatusSchema,
  getTicketHistorySchema,
  getHistoryDetailSchema,
};