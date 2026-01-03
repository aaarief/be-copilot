const { z } = require("zod");

// Validator untuk kirim pesan
const chatWithAgentSchema = z.object({
  body: z.object({
    message: z
      .string()
      .min(1, "Message tidak boleh kosong")
      .max(2000, "Message terlalu panjang (max 2000 karakter)"),
  }),
});

// Validator untuk parameter Session ID
const chatSessionIdSchema = z.object({
  params: z.object({
    sessionId: z.string().min(1, "Session ID tidak boleh kosong"),
  }),
});

const getChatSessionsSchema = z.object({
  query: z.object({
    limit: z.coerce
      .number({ invalid_type_error: "Limit harus berupa angka" })
      .int("Limit harus bilangan bulat")
      .min(1, "Limit minimal 1")
      .optional(),

    page: z.coerce.number().int().min(1).optional(),
  }),
});

module.exports = {
  chatWithAgentSchema,
  chatSessionIdSchema,
  getChatSessionsSchema,
};