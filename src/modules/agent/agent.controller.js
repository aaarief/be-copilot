// src/controllers/agentController.js
/**
 * Agent Controller
 * Handle chatbot dan agent interactions
 */

// Pastikan path ini sesuai dengan lokasi file agent Anda
const { handleUserMessage, getAllSessions } = require("./services/chat.service");
const prisma = require("../../shared/db/prisma");
const crypto = require("crypto");
const { NotFoundError } = require("../../shared/utils/customError");

/**
 * POST /agent/chat | POST /agent/chat/:sessionId
 * Chat dengan agent - start new session atau continue existing session
 */
async function chatWithAgent(req, res, next) {
  try {
    // ============================================================
    // 1. DATA EXTRACTION (WITH FALLBACK)
    // ============================================================
    // Ambil data dari req.validated (jika middleware sukses) atau fallback ke req.body/params
    const message = req.validated?.body?.message || req.body?.message;
    let sessionId = req.validated?.params?.sessionId || req.params?.sessionId;

    // ============================================================
    // 2. VALIDATION
    // ============================================================
    if (!message) {
      // Return 400 jika message kosong (Manual check sebagai safety net)
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Message field is required in request body",
        },
      });
    }

    // ============================================================
    // 3. SESSION HANDLING
    // ============================================================
    // Jika sessionId tidak ada di URL (New Chat), generate UUID baru
    const isNewSession = !sessionId;
    if (isNewSession) {
      sessionId = crypto.randomUUID();
      console.log(`[AGENT] ✨ New chat session initiated: ${sessionId}`);
    } else {
      console.log(`[AGENT] 💬 Continue chat session: ${sessionId}`);
    }

    // Log preview pesan (max 50 chars) untuk debugging
    const previewMsg =
      message.length > 50 ? `${message.substring(0, 50)}...` : message;
    console.log(`[AGENT] User says: "${previewMsg}"`);

    // ============================================================
    // 4. CALL AGENT LOGIC
    // ============================================================
    // Panggil fungsi utama AI Agent
    const reply = await handleUserMessage(sessionId, message);

    // ============================================================
    // 5. RESPONSE
    // ============================================================
    res.status(200).json({
      success: true,
      data: {
        sessionId,
        reply,
        isNewSession,
        timestamp: new Date().toISOString(),
      },
      message: "Message processed successfully",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /agent/chat/:sessionId
 * Get chat history untuk session tertentu
 */
async function getSessionHistory(req, res, next) {
  try {
    // 1. Extract Session ID
    const sessionId = req.validated?.params?.sessionId || req.params?.sessionId;

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: { message: "Session ID is required" },
      });
    }

    console.log(`[AGENT] 📜 Fetching history for session: ${sessionId}`);

    // 2. Fetch Data from DB
    const session = await prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: {
          orderBy: { createdAt: "asc" }, // Urutkan dari yang terlama ke terbaru
        },
      },
    });

    // 3. Handle Not Found
    if (!session) {
      throw new NotFoundError(`Chat session with ID ${sessionId} not found`);
    }

    // 4. Format Data (DTO)
    // Hanya kembalikan field yang relevan untuk Frontend
    const formattedMessages = session.messages.map((msg) => ({
      id: msg.id,
      role: msg.role, // 'user' atau 'ai'
      content: msg.content,
      createdAt: msg.createdAt,
    }));

    // 5. Response
    res.status(200).json({
      success: true,
      data: {
        sessionId: session.id,
        title: session.title || "New Chat",
        messages: formattedMessages,
        messageCount: formattedMessages.length,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      },
      message: "Chat history retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /agent/chat/sessions
 * Ambil daftar semua sesi chat (Judul & ID) untuk Sidebar
 */
async function getChatSessions(req, res, next) {
  try {
    const sessions = await getAllSessions();
    
    res.status(200).json({
      success: true,
      data: sessions,
      message: "Chat sessions retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  chatWithAgent,
  getSessionHistory,
  getChatSessions,
};
