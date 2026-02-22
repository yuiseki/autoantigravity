/**
 * E2E Tests for autoag CLI
 *
 * Prerequisites:
 *   Antigravity must be installed (launch command starts it with CDP enabled)
 *
 * Run with:
 *   npm run test:e2e:windows
 */

import { describe, it, expect, afterAll } from "vitest";
import { mkdirSync } from "fs";
import { spawnSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..", "..", "..");
const CLI = path.join(PROJECT_ROOT, "src", "cli.ts");
const E2E_WORKSPACE =
  process.env.AUTOAG_E2E_WORKSPACE ??
  path.resolve(PROJECT_ROOT, "..", "autoantigravitytest");

const INPUT_MESSAGE = "こんにちは。私はAntigravityです。よろしくお願いします！";
let testWindowTitle: string | undefined;

const describeWindows = process.platform === "win32" ? describe : describe.skip;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function targetArgs(...commandArgs: string[]): string[] {
  if (!testWindowTitle) {
    throw new Error("testWindowTitle is not set. Did Step 0 (launch) succeed?");
  }
  return ["--title", testWindowTitle, ...commandArgs];
}

/**
 * Run an autoag CLI command and return its stdout/stderr/status.
 * Timeout defaults to 5 minutes (for `wait` command).
 */
function runAutoAntigravity(
  args: string[],
  timeoutMs = 300_000,
): {
  status: number;
  stdout: string;
  stderr: string;
} {
  const result = spawnSync("npx", ["tsx", CLI, ...args], {
    cwd: PROJECT_ROOT,
    timeout: timeoutMs,
    encoding: "utf8",
    shell: true,
  });
  return {
    status: result.status ?? -1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

describeWindows("autoag Windows E2E tests", () => {
  it(
    "Step 0: Launch Antigravity test workspace with CDP",
    async () => {
      mkdirSync(E2E_WORKSPACE, { recursive: true });

      console.log("[E2E] Launching Antigravity test workspace...");
      console.log("[E2E] workspace:", E2E_WORKSPACE);
      const { status, stdout, stderr } = runAutoAntigravity(
        ["launch", E2E_WORKSPACE],
        60_000,
      );
      console.log("[E2E] stdout:", stdout.trim());
      if (stderr.trim()) console.error("[E2E] stderr:", stderr.trim());
      expect(
        status,
        `Expected exit code 0, got ${status}\nstdout: ${stdout}\nstderr: ${stderr}`,
      ).toBe(0);

      const titleMatch = stdout.match(/Workbench ready: "([^"]+)"/);
      expect(
        titleMatch,
        `Failed to parse launched window title from stdout: ${stdout}`,
      ).toBeTruthy();
      testWindowTitle = titleMatch?.[1];
      console.log("[E2E] Test window title:", testWindowTitle);

      // Give the app a bit more time to settle before UI interactions.
      await sleep(5000);
    },
    70_000,
  );

  it('Step 1: autoag model "Gemini 3 Flash"', () => {
    console.log('[E2E] Switching model to "Gemini 3 Flash"...');
    const { status, stdout, stderr } = runAutoAntigravity(
      targetArgs("model", "Gemini 3 Flash"),
    );
    console.log("[E2E] stdout:", stdout.trim());
    if (stderr.trim()) console.error("[E2E] stderr:", stderr.trim());
    expect(
      status,
      `Expected exit code 0, got ${status}\nstdout: ${stdout}\nstderr: ${stderr}`,
    ).toBe(0);
    expect(stdout.toLowerCase()).toMatch(/switched|success/);
  });

  it('Step 2: autoag mode "Fast"', () => {
    console.log('[E2E] Switching mode to "Fast"...');
    const { status, stdout, stderr } = runAutoAntigravity(
      targetArgs("mode", "Fast"),
    );
    console.log("[E2E] stdout:", stdout.trim());
    if (stderr.trim()) console.error("[E2E] stderr:", stderr.trim());
    expect(
      status,
      `Expected exit code 0, got ${status}\nstdout: ${stdout}\nstderr: ${stderr}`,
    ).toBe(0);
    expect(stdout.toLowerCase()).toMatch(/switched|success/);
  });

  it('Step 3: autoag input "<message>"', () => {
    console.log("[E2E] Injecting text...");
    const { status, stdout, stderr } = runAutoAntigravity(
      targetArgs("input", INPUT_MESSAGE),
    );
    console.log("[E2E] stdout:", stdout.trim());
    if (stderr.trim()) console.error("[E2E] stderr:", stderr.trim());
    expect(
      status,
      `Expected exit code 0, got ${status}\nstdout: ${stdout}\nstderr: ${stderr}`,
    ).toBe(0);
    expect(stdout.toLowerCase()).toMatch(/injected|success/);
  });

  it("Step 4: autoag submit", () => {
    console.log("[E2E] Submitting chat...");
    const { status, stdout, stderr } = runAutoAntigravity(targetArgs("submit"));
    console.log("[E2E] stdout:", stdout.trim());
    if (stderr.trim()) console.error("[E2E] stderr:", stderr.trim());
    expect(
      status,
      `Expected exit code 0, got ${status}\nstdout: ${stdout}\nstderr: ${stderr}`,
    ).toBe(0);
    expect(stdout.toLowerCase()).toMatch(/submitted|success/);
  });

  it(
    "Step 5: autoag wait (up to 5 minutes)",
    async () => {
      console.log("[E2E] Sleeping 2s before wait...");
      await sleep(2000);
      console.log("[E2E] Waiting for response...");
      const { status, stdout, stderr } = runAutoAntigravity(
        targetArgs("wait"),
        5 * 60 * 1000,
      );
      console.log("[E2E] stdout:", stdout.trim());
      if (stderr.trim()) console.error("[E2E] stderr:", stderr.trim());
      expect(
        status,
        `Expected exit code 0, got ${status}\nstdout: ${stdout}\nstderr: ${stderr}`,
      ).toBe(0);
      expect(stdout.toLowerCase()).toMatch(/complete|response/);
    },
    6 * 60 * 1000,
  );

  it("Step 6: autoag read", () => {
    console.log("[E2E] Reading last response...");
    const { status, stdout, stderr } = runAutoAntigravity(targetArgs("read"));

    console.log("[E2E] stdout:", stdout.trim());
    if (stderr.trim()) console.error("[E2E] stderr:", stderr.trim());
    expect(
      status,
      `Expected exit code 0, got ${status}\nstdout: ${stdout}\nstderr: ${stderr}`,
    ).toBe(0);
    expect(stdout.trim().length).toBeGreaterThan(0);
  });

  afterAll(() => {
    // 1. Close the test window
    if (testWindowTitle) {
      console.log("[E2E] Teardown: Closing Antigravity test window...");
      runAutoAntigravity(["--title", testWindowTitle, "close"]);
    }

    // 2. Restore model and mode on the remaining (development) window
    // No --title needed: connectToWorkbench falls back to any available workbench
    console.log('[E2E] Teardown: Restoring model to "Claude Sonnet 4.6"...');
    runAutoAntigravity(["model", "Claude Sonnet 4.6"]);

    console.log('[E2E] Teardown: Restoring mode to "Planning"...');
    runAutoAntigravity(["mode", "Planning"]);

    console.log("[E2E] Teardown: Done.");
  });
});
