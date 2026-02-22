import fs from "fs";
import os from "os";
import path from "path";

export type HostPlatform = "windows" | "macos" | "linux";

export interface KeyShortcut {
    key: string;
    code: string;
    virtualKeyCode: number;
    modifiers: number;
}

export interface AntigravityLaunchSpec {
    command: string;
    args: string[];
}

export function getHostPlatform(): HostPlatform {
    switch (process.platform) {
        case "win32":
            return "windows";
        case "darwin":
            return "macos";
        default:
            return "linux";
    }
}

export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * CDP modifier bitmask: Alt=1, Ctrl=2, Meta(Command)=4, Shift=8
 */
export function getNewWindowShortcut(): KeyShortcut {
    const base = {
        key: "N",
        code: "KeyN",
        virtualKeyCode: 78,
    };

    if (getHostPlatform() === "macos") {
        return {
            ...base,
            modifiers: 12, // Meta(4) + Shift(8)
        };
    }

    return {
        ...base,
        modifiers: 10, // Ctrl(2) + Shift(8)
    };
}

function firstExisting(paths: string[]): string | null {
    for (const p of paths) {
        if (fs.existsSync(p)) return p;
    }
    return null;
}

export function resolveAntigravityLaunchSpec(options: {
    executablePath?: string;
    port: number;
    workspacePath?: string;
}): AntigravityLaunchSpec {
    const debugArg = `--remote-debugging-port=${options.port}`;
    const workspaceArgs = options.workspacePath ? [options.workspacePath] : [];

    if (options.executablePath) {
        return {
            command: options.executablePath,
            args: [debugArg, ...workspaceArgs],
        };
    }

    const platform = getHostPlatform();

    if (platform === "windows") {
        const localAppData =
            process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
        const exe = path.join(
            localAppData,
            "Programs",
            "Antigravity",
            "Antigravity.exe",
        );
        return {
            command: exe,
            args: [debugArg, ...workspaceArgs],
        };
    }

    if (platform === "macos") {
        const exe =
            firstExisting([
                "/Applications/Antigravity.app/Contents/MacOS/Antigravity",
                path.join(
                    os.homedir(),
                    "Applications",
                    "Antigravity.app",
                    "Contents",
                    "MacOS",
                    "Antigravity",
                ),
            ]) ??
            "open";

        if (exe === "open") {
            return {
                command: "open",
                args: ["-a", "Antigravity", "--args", debugArg, ...workspaceArgs],
            };
        }

        return {
            command: exe,
            args: [debugArg, ...workspaceArgs],
        };
    }

    const exe =
        firstExisting([
            "/usr/bin/antigravity",
            "/usr/local/bin/antigravity",
            "/opt/Antigravity/antigravity",
        ]) ?? "antigravity";

    return {
        command: exe,
        args: [debugArg, ...workspaceArgs],
    };
}
