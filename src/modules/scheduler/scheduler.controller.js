const schedulerService = require("./jobs/predictAll.job");

// Ambil CRON_SECRET dari Environment Variables
const CRON_SECRET = process.env.CRON_SECRET;

async function getStatus(req, res, next) {
  try {
    const status = await schedulerService.getSchedulerStatus();

    res.status(200).json({
      success: true,
      data: status,
      message: "Scheduler status retrieved successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

async function triggerManual(req, res, next) {
  try {
    console.log(`[SCHEDULER] Manual trigger requested`);

    const result = await schedulerService.triggerManualUpdate();

    res.status(200).json({
      success: true,
      message: "Manual update triggered successfully",
      data: result,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    if (error.message.includes("Update process is already running")) {
      return res.status(409).json({
        success: false,
        error: "Conflict",
        message: "Update process is already running. Please wait.",
      });
    }
    next(error);
  }
}

async function triggerCronUpdate(req, res, next) {
  try {
    // 🛑 VALIDASI KEAMANAN: Memastikan permintaan datang dari Vercel Cron Job yang sah
    const authHeader = req.headers.authorization;

    // Vercel mengirim header dalam format: Authorization: Bearer <CRON_SECRET>
    if (!CRON_SECRET) {
      console.error("[SCHEDULER] CRON_SECRET is not configured!");
      return res
        .status(500)
        .json({ success: false, message: "Server configuration error." });
    }

    if (!authHeader || authHeader !== `Bearer ${CRON_SECRET}`) {
      console.warn("[SCHEDULER] Unauthorized attempt to trigger Cron Job.");
      return res
        .status(401)
        .json({ success: false, message: "Unauthorized: Invalid CRON_SECRET" });
    }

    console.log(`[SCHEDULER] Vercel Cron trigger authorized and requested`);

    // Eksekusi jika otorisasi sukses
    const result = await schedulerService.executeScheduledUpdate(
      "CRON_SERVICE"
    );

    res.status(202).json({
      success: true,
      message:
        "Vercel Cron update process triggered successfully (or skipped if already running)",
      timestamp: new Date().toISOString(),
      details: result,
    });
  } catch (error) {
    console.error("[SCHEDULER] Vercel Cron trigger critical failure:", error);
    next(error);
  }
}

async function start(req, res, next) {
  try {
    const { cronPattern } = req.body || {};

    console.log(
      `[SCHEDULER] Start requested. Pattern: ${cronPattern || "default"}`
    );

    schedulerService.startScheduler(cronPattern);

    res.status(200).json({
      success: true,
      message: `Scheduler start request acknowledged (disabled in Serverless)`,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

async function stop(req, res, next) {
  try {
    console.log(`[SCHEDULER] Stop requested`);

    schedulerService.stopScheduler();

    res.status(200).json({
      success: true,
      message: "Scheduler stop request acknowledged (disabled in Serverless)",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getStatus,
  triggerManual,
  triggerCronUpdate,
  start,
  stop,
};
