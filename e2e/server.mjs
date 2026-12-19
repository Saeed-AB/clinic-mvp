// Build a disposable app without .env files, deployment integrations or instrumentation.
import { readFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";

const cwd = mkdtempSync(join(process.cwd(), ".e2e-"));
const env = {
  PATH: process.env.PATH, HOME: process.env.HOME, NODE_OPTIONS: process.env.NODE_OPTIONS,
  DATA_SOURCE: "mock", NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production",
};
let child;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child?.kill(signal));
async function next(...args) {
  child = spawn(process.execPath, [join(process.cwd(), "node_modules/next/dist/bin/next"), ...args],
    { cwd, env, stdio: "inherit" });
  const [code] = await once(child, "exit");
  if (code !== 0) throw new Error("Next.js E2E server exited: " + code);
}
try {
  for (const file of ["src", "package.json", "postcss.config.mjs", "tsconfig.json"]) {
    cpSync(file, join(cwd, file), {
      recursive: true,
      filter: path => !/[/\\](instrumentation(-client)?|sentry\.(edge|server)\.config)\.ts$/.test(path),
    });
  }
  // Use the system font only in this temporary copy, including offline CI.
  const layout = join(cwd, "src/app/layout.tsx");
  writeFileSync(layout, readFileSync(layout, "utf8").replace(
    'import { IBM_Plex_Sans_Arabic } from "next/font/google";',
    'const IBM_Plex_Sans_Arabic = (_options: unknown) => ({ variable: "" });',
  ));
  writeFileSync(join(cwd, "next.config.mjs"), "export default { experimental: { cpus: 2 } };");
  await next("build");
  await next("start", "-H", "127.0.0.1", "-p", "3011");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
