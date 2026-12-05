import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { createApp } from "./app";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../..");

// Load environment variables from repo root (.env.local takes precedence over .env)
dotenv.config({ path: path.join(repoRoot, ".env.local") });
dotenv.config({ path: path.join(repoRoot, ".env") });

const port = Number(process.env.NODE_BACKEND_PORT ?? process.env.PORT ?? 4000);
const host = process.env.HOST ?? "127.0.0.1";

const app = createApp();

app.listen(port, host, () => {
  console.log(
    `LUMEN Node.js (Express) backend listening on http://${host}:${port}`
  );
});

