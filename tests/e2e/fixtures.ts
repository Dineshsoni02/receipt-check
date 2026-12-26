import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base } from "@playwright/test";
import { type Asked, type Reply, standIn } from "../stand-in";

const ADDRESS = "http://127.0.0.1:3700";

interface Service {
  /** What the model answers, in this order. */
  replies: Reply[];
  /** What the app sent to the model. */
  asked: Asked[];
}

/** Starts the built app for each test, with an empty data folder and a stand-in for the model. */
export const test = base.extend<{ service: Service }>({
  service: [
    async ({}, provide) => {
      if (await isUp()) throw new Error(`Another server is running at ${ADDRESS}. Stop it first.`);
      const replies: Reply[] = [];
      const { model, asked, close } = await standIn(replies);
      const folder = await mkdtemp(join(tmpdir(), "receipt-check-"));
      const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
      const app = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", "3700"], {
        stdio: ["ignore", "ignore", "inherit"],
        env: {
          ...process.env,
          DATA_FOLDER: folder,
          CURRENCY: "IDR",
          GEMINI_API_KEY: model.apiKey,
          MODEL_BASE_URL: model.baseUrl,
          MODEL_NAME: model.name,
          REQUESTS_PER_MINUTE: "600",
        },
      });
      const isStopped = new Promise((resolve) => app.once("exit", resolve));
      try {
        while (!(await isUp())) {
          if (app.exitCode !== null)
            throw new Error('The app didn\'t start. Is it built? "npm run build"');
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        await provide({ replies, asked });
      } finally {
        app.kill();
        await isStopped;
        await close();
        await rm(folder, { recursive: true, force: true, maxRetries: 5 });
      }
    },
    { auto: true },
  ],
});

async function isUp(): Promise<boolean> {
  return fetch(ADDRESS).then(
    () => true,
    () => false,
  );
}
