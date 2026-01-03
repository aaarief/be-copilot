/**
 * Agent Service / Predictive Agent
 * Core logic for the AI Predictive Maintenance Chatbot.
 * Handles session management, context retrieval, system prompting, and AI interaction.
 */

const {
  HumanMessage,
  AIMessage,
  SystemMessage,
} = require("@langchain/core/messages");
const {
  getMachineById,
} = require("../../machines/services/prediction.service");
const prisma = require("../../../shared/db/prisma");
const { getGeminiModel } = require("../../../shared/ai/gemini.factory");

// Initialize LLM with low temperature for consistent technical answers
const llm = getGeminiModel(0.3);

// ==========================================
// HELPER FUNCTIONS
// ==========================================

/**
 * Retrieves chat history from the database for context window.
 * Limits to the last 10 messages to save tokens.
 */
async function getHistoryFromDb(sessionId) {
  const chatMessages = await prisma.chatMessage.findMany({
    where: { sessionId: sessionId },
    orderBy: { createdAt: "asc" },
    take: 6,
  });

  return chatMessages
    .map((msg) => {
      if (msg.role === "user") return new HumanMessage(msg.content);
      if (msg.role === "ai") return new AIMessage(msg.content);
      return null;
    })
    .filter((msg) => msg !== null);
}

/**
 * Extracts Machine ID (e.g., M_001, L_012) from text using Regex.
 */
function extractMachineId(text) {
  const match = text.match(/\b([HML]_?\d+)\b/i);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Retrieves the last mentioned Machine ID from recent user history.
 * Used for context awareness when user asks follow-up questions like "How about its temperature?".
 */
async function findLastContextId(sessionId) {
  const lastMessage = await prisma.chatMessage.findFirst({
    where: { sessionId, role: "user" },
    orderBy: { createdAt: "desc" },
  });
  if (lastMessage) {
    return extractMachineId(lastMessage.content);
  }
  return null;
}

/**
 * Generates a creative and relevant title for the chat session using AI.
 * This runs asynchronously to avoid blocking the user response.
 */
async function generateCreativeTitle(userPrompt, aiAnswer) {
  try {
    const prompt = `
      Task: Create a SHORT TITLE (max 5 words) for this conversation.
      User: "${userPrompt}"
      AI: "${aiAnswer}"
      
      Requirements:
      - Concise, engaging, reflecting the main technical topic.
      - No quotation marks.
      - Example: "L_001 Temperature Analysis", "Turbine Failure Prediction".
      
      TITLE:
    `;

    const response = await llm.invoke([new HumanMessage(prompt)]);
    return response.content.trim();
  } catch (error) {
    console.warn("[AGENT] Title generation failed:", error.message);
    return `Chat: ${userPrompt.substring(0, 20)}...`;
  }
}

/**
 * 🔥 UPDATED: Advanced Fleet Overview
 * Mengambil data lintas tabel: Machine, Prediction, dan MaintenanceTicket.
 * Melakukan agregasi (COUNT/GROUP BY) agar AI tidak perlu menghitung manual.
 */
async function getFleetOverview() {
  try {
    const ticketStats = await prisma.maintenanceTicket.groupBy({
      by: ["priority"],
      where: { status: true },
      _count: { id: true },
    });

    // Format statistik tiket ke string
    let ticketSummary = "NO OPEN TICKETS.";
    let totalTickets = 0;
    if (ticketStats.length > 0) {
      const statsStr = ticketStats
        .map((t) => `${t.priority}: ${t._count.id}`)
        .join(", ");
      totalTickets = ticketStats.reduce((acc, curr) => acc + curr._count.id, 0);
      ticketSummary = `${totalTickets} OPEN TICKETS (${statsStr})`;
    }

    // 2. Ambil Detail Tiket Aktif (List View)
    // Ini menjawab: "Mesin mana saja yang punya tiket?"
    const activeTickets = await prisma.maintenanceTicket.findMany({
      where: { status: true },
      select: {
        id: true,
        machineId: true,
        title: true,
        priority: true,
        expectedFailureAt: true,
      },
      orderBy: { priority: "asc" }, // Urgent dulu
    });

    // 3. Ambil Data Mesin & Prediksi
    // Ini menjawab: "Bagaimana kondisi global mesin?"
    const machines = await prisma.machine.findMany({
      select: {
        id: true,
        classification: true,
        predictions: {
          take: 1,
          select: { forecast: true, countdown: true },
        },
      },
      orderBy: { id: "asc" },
    });

    // --- MENYUSUN STRING KONTEKS (HEMAT TOKEN) ---

    let overview = `=== 📊 EXECUTIVE SUMMARY ===\n`;
    overview += `- Total Machines: ${machines.length}\n`;
    overview += `- Ticket Status: ${ticketSummary}\n`;

    overview += `\n=== 🎫 ACTIVE TICKET DETAILS ===\n`;
    if (activeTickets.length === 0) {
      overview += "(None)\n";
    } else {
      activeTickets.forEach((t) => {
        const due = t.expectedFailureAt
          ? t.expectedFailureAt.toISOString().split("T")[0]
          : "Unknown";
        overview += `[Ticket #${t.id}] Machine: ${t.machineId} | Priority: ${t.priority} | Issue: ${t.title} | Due: ${due}\n`;
      });
    }

    overview += `\n=== 🏭 MACHINE HEALTH STATUS ===\n`;
    const unhealthy = machines.filter(
      (m) =>
        m.classification !== "No Failure" ||
        (m.predictions[0] && m.predictions[0].forecast !== "No Failure")
    );

    if (unhealthy.length === 0) {
      overview += "All machines are HEALTHY.\n";
    } else {
      unhealthy.forEach((m) => {
        const pred = m.predictions[0];
        let status = m.classification;
        if (status === "No Failure" && pred) {
          status = `⚠️ Predicted: ${pred.forecast} (${pred.countdown}h)`;
        }
        overview += `- ${m.id}: ${status}\n`;
      });
    }

    // Tambahkan footer ringkas untuk mesin sehat
    const healthyCount = machines.length - unhealthy.length;
    overview += `(And ${healthyCount} other machines are running normally/No Failure)`;

    return overview;
  } catch (err) {
    console.error("Failed to fetch fleet overview:", err);
    return "Error fetching global database data.";
  }
}

/**
 * Membangun System Prompt yang Dinamis.
 * Menggabungkan Pengetahuan Domain (Rumus/Threshold) dengan Data Real-time (Global & Spesifik).
 */
function buildSystemPrompt(fleetOverview, specificMachineContext) {
  return `
      ROLE: Anda adalah Expert AI Predictive Maintenance Copilot untuk sistem manufaktur (Total 20 Mesin). Anda memiliki akses baca ke seluruh database.

      === 1. KNOWLEDGE BASE (ATURAN DOMAIN) ===
      
      A. STRUKTUR MESIN:
         - **L-sized (12 Unit):** [L_001 ... L_012]
         - **M-sized (6 Unit):** [M_001 ... M_006]
         - **H-sized (2 Unit):** [H_001, H_002]

      B. FUNGSI SENSOR:
         - **Air/Process Temp:** Indikator Heat Dissipation.
         - **RPM:** Indikator Power Failure.
         - **Torque:** Indikator Tool Wear & Overstrain.

      C. LOGIKA DIAGNOSA & AMBANG BATAS (CRITICAL THRESHOLDS):
        Gunakan rumus ini untuk menjelaskan MENGAPA mesin rusak:
         1. **Tool Wear Failure (TWF):** Tool Wear > 200 min.
         2. **Heat Dissipation Failure (HDF):** Selisih (Process Temp - Air Temp) < 8.6 K.
         3. **Power Failure (PWF):** Power < 3500 W atau > 9000 W.
            *Rumus Power:* Power = Torque (Nm) * (Rotational Speed (RPM) * 0.1047).
         4. **Overstrain Failure (OSF):** Load (Tool Wear * Torque) > Threshold.
            *Thresholds:* Mesin L > 11.000, Mesin M > 12.000, Mesin H > 13.000.

      === 2. 🗄️ LAPORAN DATABASE GLOBAL (READ-ONLY) ===
      (Gunakan bagian ini untuk menjawab pertanyaan umum seperti "Ada berapa tiket?", "Mesin mana yang rusak?")
      ${fleetOverview}

      === 3. 🔍 TELEMETRI MESIN SPESIFIK (DEEP DIVE) ===
      (Gunakan bagian ini HANYA jika user bertanya tentang ID mesin tertentu untuk analisis mendalam)
      ${
        specificMachineContext ||
        "Tidak ada ID mesin spesifik yang terdeteksi dalam prompt user."
      }

      === 4. INSTRUKSI PENTING (BACA DENGAN TELITI) ===
      1. **PRIORITAS KONTEKS:** Fokuslah menjawab pertanyaan TERAKHIR user. Jangan mengungkit informasi lama (seperti mesin L_002) jika user sudah beralih topik (misal ke M_003), KECUALI user memintanya atau ada kaitannya.
      2. **SUMBER DATA:** - Pertanyaan Global ("Ada berapa tiket?") -> Gunakan [LAPORAN DATABASE GLOBAL].
          - Pertanyaan Spesifik ("Kondisi L_001?") -> Gunakan [TELEMETRI MESIN SPESIFIK].
      3. **FORECAST:** Jika ada data "Countdown" atau prediksi masa depan, peringatkan user dengan tegas.
      4. **STRICTNESS (KEJUJURAN):** Jangan mengarang data (Halusinasi). Jika sebuah tiket tidak tertulis di Global Report, berarti tiket itu TIDAK ADA.
      5. **BAHASA:** Bahasa Indonesia Profesional & Teknis.
      6. **GAYA BICARA:** Lugas, to-the-point, dan Solutif. Jangan bertele-tele mengulang informasi yang tidak ditanya.
    `;
}

// ==========================================
// MAIN LOGIC
// ==========================================

// ... imports dan helper functions ...

async function handleUserMessage(sessionId, userMessage) {
  try {
    // 🔥 PERBAIKAN: PASTIKAN SESI ADA DULU SEBELUM MENYIMPAN PESAN!
    // Kita buat sesi dengan judul default "New Chat".
    // Judul ini nanti akan direvisi otomatis oleh AI di langkah terakhir.
    await prisma.chatSession.upsert({
      where: { id: sessionId },
      update: { updatedAt: new Date() }, // Jika sudah ada, update waktu
      create: {
        id: sessionId,
        title: "New Chat", // Judul sementara wajib ada
        createdAt: new Date(),
      },
    });

    // 1. Load History
    let history = await getHistoryFromDb(sessionId);
    const isFirstMessage = history.length === 0;

    // 2. Sekarang AMAN untuk menyimpan pesan user
    // Karena sessionId sudah pasti ada di tabel chatSession
    await prisma.chatMessage.create({
      data: { sessionId, content: userMessage, role: "user" },
    });

    const fleetOverview = await getFleetOverview();

    // 3. Logic Data Fetching & System Prompt
    let machineId = extractMachineId(userMessage);
    let isContextFromHistory = false;

    if (!machineId) {
      machineId = await findLastContextId(sessionId);
      if (machineId) isContextFromHistory = true;
    }

    let specificMachineContext = "";
    if (machineId) {
      try {
        const data = await getMachineById(machineId);
        const sensor = data.sensorData || {};
        const prediction = data.predicted || {};
        const forecastStr =
          prediction.forecast && prediction.forecast !== "No Failure"
            ? `⚠️ ${prediction.forecast} (in ${prediction.countdown || "?"}h)`
            : "✅ Safe";

        specificMachineContext = `
        === [MONITORING DATA: ${machineId}] ===
        Timestamp: ${sensor.timestamp || "Just Now"}
        Status: ${sensor.classification}
        Forecast: ${forecastStr}
        
        SENSORS:
        - Air Temp: ${sensor.airTemperature} C
        - Process Temp: ${sensor.processTemperature} C
        - RPM: ${sensor.rotationalSpeed}
        - Torque: ${sensor.torque} Nm
        - Tool Wear: ${sensor.toolWear} min
        - Recommendation: ${prediction.recommendation || "-"}
        `;
      } catch (err) {
        console.warn(`[AGENT] Failed data fetch: ${err.message}`);
      }
    }

    // 4. Invoke LLM
    const systemPromptContent = buildSystemPrompt(
      fleetOverview,
      specificMachineContext
    );
    const messagesToSend = [
      new SystemMessage(systemPromptContent),
      ...history,
      new HumanMessage(userMessage),
    ];

    let reply = "";
    try {
      const response = await llm.invoke(messagesToSend);
      reply = response.content;
    } catch (llmError) {
      if (llmError.message.includes("429") || llmError.status === 429) {
        reply =
          "Maaf, sistem sedang sibuk (Batas Kuota AI). Mohon tunggu 15-30 detik.";
      } else {
        throw llmError;
      }
    }

    if (!reply) reply = "Maaf, tidak ada respon dari sistem AI.";

    // 5. Save AI Reply
    await prisma.chatMessage.create({
      data: { sessionId, content: reply, role: "ai" },
    });

    // 6. Generate Creative Title (Background Process)
    // Update judul "New Chat" tadi dengan judul kreatif dari AI
    if (isFirstMessage) {
      try {
        const newTitle = await generateCreativeTitle(userMessage, reply);
        console.log(`[AGENT] 🏷️ Updating Title to: "${newTitle}"`);

        await prisma.chatSession.update({
          where: { id: sessionId },
          data: { title: newTitle },
        });
      } catch (titleError) {
        console.warn("[AGENT] Failed to update title:", titleError);
      }
    }

    return reply;
  } catch (error) {
    console.error("🔥 [AGENT ERROR]:", error);
    return "Maaf, terjadi kesalahan internal pada sistem agen cerdas.";
  }
}

/**
 * Mengambil semua sesi chat untuk sidebar.
 * Diurutkan berdasarkan updatedAt descending (terbaru diatas).
 */
async function getAllSessions() {
  try {
    const rawSessions = await prisma.chatSession.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const sessions = rawSessions.map((session) => ({
      sessionId: session.id, // <--- Ubah nama field di sini
      title: session.title,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    }));
    
    return sessions;
  } catch (error) {
    throw new Error("Failed to fetch chat sessions");
  }
}

module.exports = { handleUserMessage, getAllSessions };
