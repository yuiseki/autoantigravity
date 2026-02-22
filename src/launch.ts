import fs from "fs";
import { spawn } from "child_process";
import path from "path";
import { CDPClient, CDPTarget } from "./cdp.js";
import { resolveAntigravityLaunchSpec, sleep } from "./platform.js";

const DEFAULT_PORT = 9222;
const DEFAULT_WAIT_MS = 30_000;

export interface LaunchAntigravityOptions {
    executablePath?: string;
    port?: number;
    waitMs?: number;
    workspacePath?: string;
}

export interface LaunchAntigravityResult {
    command: string;
    args: string[];
    title?: string;
}

function isWorkbenchTarget(t: CDPTarget): boolean {
    return t.type === "page" && t.url.includes("workbench.html");
}

function pickLaunchedTarget(
    targets: CDPTarget[],
    beforeIds: Set<string>,
    workspacePath?: string,
): CDPTarget | undefined {
    const workbench = targets.filter(isWorkbenchTarget);
    if (workbench.length === 0) return undefined;

    const fresh = workbench.filter((t) => !beforeIds.has(t.id));
    const pool = fresh.length > 0 ? fresh : workbench;

    if (workspacePath) {
        const base = path.basename(workspacePath).toLowerCase();
        const byWorkspace = pool.find((t) => t.title.toLowerCase().includes(base));
        if (byWorkspace) return byWorkspace;
    }

    return pool.find((t) => t.title === "Antigravity") ?? pool[0];
}

export async function launchAntigravity(
    options: LaunchAntigravityOptions = {},
): Promise<LaunchAntigravityResult> {
    const port = options.port ?? DEFAULT_PORT;
    const waitMs = options.waitMs ?? DEFAULT_WAIT_MS;

    let beforeIds = new Set<string>();
    try {
        const beforeTargets = await CDPClient.discoverTargets(port);
        beforeIds = new Set(beforeTargets.filter(isWorkbenchTarget).map((t) => t.id));
    } catch {
        // CDP may not be up yet. That's expected for the first launch.
    }

    const spec = resolveAntigravityLaunchSpec({
        executablePath: options.executablePath,
        port,
        workspacePath: options.workspacePath,
    });

    if (path.isAbsolute(spec.command) && !fs.existsSync(spec.command)) {
        throw new Error(`Antigravity executable not found: ${spec.command}`);
    }

    try {
        const child = spawn(spec.command, spec.args, {
            detached: true,
            stdio: "ignore",
        });
        child.unref();
    } catch (err) {
        throw new Error(
            `Failed to launch Antigravity (${spec.command}): ${err instanceof Error ? err.message : String(err)}`,
        );
    }

    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
        try {
            const targets = await CDPClient.discoverTargets(port);
            const target = pickLaunchedTarget(targets, beforeIds, options.workspacePath);
            if (target) {
                // Titles may update shortly after startup (workspace load / final window title).
                await sleep(1500);
                let finalTitle = target.title;
                try {
                    const finalTargets = await CDPClient.discoverTargets(port);
                    finalTitle =
                        finalTargets.find((t) => t.id === target.id)?.title ?? target.title;
                } catch {
                    // Keep the best title we already have.
                }
                return {
                    command: spec.command,
                    args: spec.args,
                    title: finalTitle,
                };
            }
        } catch {
            // Antigravity may still be starting.
        }

        await sleep(500);
    }

    return {
        command: spec.command,
        args: spec.args,
    };
}
