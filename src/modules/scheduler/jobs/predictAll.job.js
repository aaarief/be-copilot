const cron = require("node-cron");
const predictionService = require("../../machines/services/prediction.service");
const redis = require("../../../shared/cache/redis");

const SCHEDULER_STATE_KEY = "scheduler:state";

let isRunning = false;
let ioInstance = null;

const log = (msg) => console.log(`[SCHEDULER] ${msg}`);
const logError = (msg, err) => console.error(`[SCHEDULER] ❌ ${msg}`, err);

async function saveLastRunState(state) {
  const startSave = Date.now();
  try {
    log(`💾 Saving state to Redis...`);
    const payload = {
      timestamp: new Date().toISOString(),
      ...state,
    };
    await redis.set(SCHEDULER_STATE_KEY, JSON.stringify(payload));
    log(`💾 State saved to Redis in ${Date.now() - startSave}ms`);
  } catch (err) {
    logError("Failed to save state to Redis:", err.message);
  }
}

async function getLastRunState() {
  try {
    const data = await redis.get(SCHEDULER_STATE_KEY);
    if (data) {
      return JSON.parse(data);
    }
    log(`🔍 No previous state found in Redis`);
    return null;
  } catch (err) {
    logError("Failed to fetch state from Redis:", err.message);
    return null;
  }
}

async function executeScheduledUpdate(triggerSource = "SYSTEM") {
  const executionId = Date.now().toString().slice(-4);
  log(
    `🚀 [ExecID:${executionId}] Starting Update Process via ${triggerSource}`
  );

  if (isRunning) {
    log(
      `⏸️ [ExecID:${executionId}] Previous update still running. Skipping this cycle.`
    );
    return null;
  }

  isRunning = true;
  const startTime = Date.now();
  const runTime = new Date();

  try {
    log(`🔄 [ExecID:${executionId}] Calling Prediction Service (Batch)...`);

    const results = await predictionService.predictAllMachines();

    const totalResults = results.length;
    log(
      `📥 [ExecID:${executionId}] Received ${totalResults} machine results from Service`
    );

    const duration = Date.now() - startTime;
    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    const stateData = {
      success: true,
      total: totalResults,
      successCount,
      failCount,
      duration,
      triggerSource,
    };

    log(`✅ [ExecID:${executionId}] Update COMPLETED in ${duration}ms`);
    log(
      `📊 [ExecID:${executionId}] Stats: ${successCount} OK / ${failCount} Failed`
    );

    await saveLastRunState(stateData);

    if (ioInstance) {
      log(
        `📡 [ExecID:${executionId}] Emitting 'machines:updated' to Socket clients`
      );
      ioInstance.emit("machines:updated", {
        timestamp: runTime.toISOString(),
        ...stateData,
      });
    } else {
      log(
        `⚠️ [ExecID:${executionId}] Socket.IO instance not set. Skipping realtime emit.`
      );
    }

    return stateData;
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorState = {
      success: false,
      error: error.message,
      duration,
      triggerSource,
    };

    logError(`[ExecID:${executionId}] Critical Failure!`, error.message);

    await saveLastRunState(errorState);

    throw error;
  } finally {
    isRunning = false;
    log(`🔓 [ExecID:${executionId}] Lock released.`);
  }
}

function startScheduler(cronPattern) {
  log(`⚠️ Scheduler START REQUESTED. Disabled in Serverless environment.`);
}

function stopScheduler() {
  log(`⚠️ Scheduler STOP REQUESTED. Disabled in Serverless environment.`);
}

async function getSchedulerStatus() {
  const lastRunData = await getLastRunState();

  const status = {
    isRunning: isRunning,
    isActive: false, // Hardcoded false karena cron internal dimatikan
    cronPattern: "External Cron (Vercel/Manual)",
    lastRunTime: lastRunData ? lastRunData.timestamp : null,
    lastRunStatus: lastRunData,
  };

  return status;
}

async function triggerManualUpdate() {
  log(`👆 Manual update triggered via API`);
  if (isRunning) {
    throw new Error("Update process is already running. Please wait.");
  }
  return executeScheduledUpdate("MANUAL");
}

function setSocketIO(io) {
  ioInstance = io;
  log(`🔌 Socket.IO instance registered successfully.`);
}

module.exports = {
  startScheduler,
  stopScheduler,
  getSchedulerStatus,
  triggerManualUpdate,
  executeScheduledUpdate,
  setSocketIO,
};
