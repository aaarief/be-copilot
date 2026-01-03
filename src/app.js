const express = require("express");
const cors = require("cors");
const routes = require("./routes");
const {
  errorHandler,
  notFoundHandler,
} = require("./shared/middleware/errorHandler");
const { logger } = require("./shared/middleware/logger");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yamljs");
const path = require("path");

const app = express();

const allowedOriginsString = process.env.CORS_ORIGIN || "http://localhost:3000";

const allowedOrigins = allowedOriginsString
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);

const corsOptions = {
  origin: allowedOrigins,
  credentials: true,
};

app.use(cors(corsOptions));

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

app.use(logger);

app.use("/api", routes);
app.use("/", routes);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "PMCopilot API running",
    docs: "/api/docs",
    base: "/api",
  });
});

app.get("/api", (req, res) => {
  res.status(200).json({ success: true, message: "PMCopilot API base" });
});

const swaggerDocument = YAML.load(path.join(__dirname, "swagger.yaml"));

app.get("/swagger.yaml", (req, res) => {
  res.sendFile(path.join(__dirname, "swagger.yaml"));
});

app.get("/docs", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Swagger UI</title>
        <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist/swagger-ui.css" />
      </head>
      <body>
        <div id="swagger-ui"></div>
        <script src="https://unpkg.com/swagger-ui-dist/swagger-ui-bundle.js"></script>
        <script src="https://unpkg.com/swagger-ui-dist/swagger-ui-standalone-preset.js"></script>
        <script>
          window.onload = function() {
            SwaggerUIBundle({
              url: window.location.origin + '/swagger.yaml',
              dom_id: '#swagger-ui',
              presets: [
                SwaggerUIBundle.presets.apis,
                SwaggerUIStandalonePreset
              ],
              layout: "StandaloneLayout"
            });
          };
        </script>
      </body>
    </html>
  `);
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
