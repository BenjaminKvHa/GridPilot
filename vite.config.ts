import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
const headers = Object.fromEntries(
  readFileSync("public/_headers", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(": ")),
);
export default defineConfig({
  plugins: [
    react(),
    {
      name: "production-policy",
      apply: "build",
      transformIndexHtml() {
        return [
          {
            tag: "meta",
            attrs: {
              "http-equiv": "Content-Security-Policy",
              content: headers["Content-Security-Policy"].replace(
                "frame-ancestors 'none'; ",
                "",
              ),
            },
            injectTo: "head-prepend",
          },
        ];
      },
    },
  ],
  preview: { headers },
  server: {
    headers: {
      ...headers,
      "Content-Security-Policy": headers["Content-Security-Policy"]
        .replace(
          "connect-src 'none'",
          "connect-src 'self' ws://localhost:* ws://127.0.0.1:*",
        )
        .replace("frame-ancestors 'none'", "script-src 'self' 'unsafe-inline'"),
    },
  },
});
