require("dotenv").config();

module.exports = {
  port: process.env.PORT || 5000,
  mlApiUrl: process.env.ML_API_URL,
  googleApiKey: process.env.GOOGLE_API_KEY,
  directDatabaseUrl: process.env.DIRECT_URL,
  redisHost: process.env.REDIS_HOST || "localhost",
  redisPort: process.env.REDIS_PORT || 6379,
  redisPassword: process.env.REDIS_PASSWORD || undefined,
  schedulerCronPattern: process.env.SCHEDULER_CRON_PATTERN || "5 7-18 * * *",

  autoStartScheduler: process.env.AUTO_START_SCHEDULER !== "false",
};
