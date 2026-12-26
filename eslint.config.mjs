import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "data/**",
    "eval/cord/**",
    "eval/ocr/node_modules/**",
    "test-results/**",
    "playwright-report/**",
  ]),
]);
