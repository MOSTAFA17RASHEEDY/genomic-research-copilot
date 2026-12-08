import app from "./app.js";
import { config } from "./lib/config.js";

// Local entry point for the web app's API: listens on a port. The app
// itself lives in app.ts, which Vercel imports directly instead (it
// manages the listening on its own). Visitors' history and audit logs
// are kept in their browsers, so there's nothing to load at startup.

app.listen(config.httpPort, () => {
  console.error(`genomic-research-copilot HTTP bridge listening on http://localhost:${config.httpPort}`);
  if (!config.geminiApiKey) {
    console.error("No server-side GEMINI_API_KEY set — running in bring-your-own-key mode (visitors use Settings).");
  }
  if (config.stateless) {
    console.error("Stateless mode: no LanceDB index or audit-log file; abstracts are ranked in memory.");
  }
});
