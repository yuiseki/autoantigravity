#!/usr/bin/env node

import {
  connectToWorkbench,
  newWindow,
  newChat,
  closeWindow,
  switchModel,
  switchMode,
  injectText,
  submitChat,
  waitForResponse,
  readLastResponse,
} from "./actions.js";
import { launchAntigravity } from "./launch.js";

const USAGE = `
autoag — CLI for Antigravity automation via CDP

Usage:
  autoag [options] <command> [args]

Options:
  -t, --title <title>    Target a specific window title (e.g. "Antigravity")

Commands:
  autoag launch [path]    Launch Antigravity with CDP enabled (opens optional path)
  autoag new             Open a brand-new Antigravity window
  autoag chat            Start a new chat session in the current window
  autoag close           Close the current Antigravity window
  autoag model <name>    Switch to the specified model
  autoag mode <name>     Switch to the specified mode (e.g. Fast, Planning)
  autoag input <text>    Inject text into the chat input (does NOT submit)
  autoag submit          Submit the current chat input
  autoag wait            Wait for the assistant response to complete
  autoag read            Read and print the last assistant response

Examples:
  autoag launch
  autoag launch "C:\\path\\to\\workspace"
  autoag new
  autoag chat
  autoag model "Gemini 3 Flash"
  autoag mode "Fast"
  autoag input "こんにちは。"
  autoag submit
  autoag wait
  autoag read
`.trim();

async function main() {
  let args = process.argv.slice(2);
  let title: string | undefined;

  // Simple option parsing
  if (args[0] === "-t" || args[0] === "--title") {
    title = args[1];
    args = args.slice(2);
  }

  const command = args[0]?.toLowerCase();

  if (!command || command === "--help" || command === "-h") {
    console.log(USAGE);
    process.exit(0);
  }

  try {
    if (command === "launch") {
      const launchArgs = args.slice(1);
      let executablePath = process.env.AUTOAG_ANTIGRAVITY_PATH;
      let workspacePath: string | undefined;

      for (let i = 0; i < launchArgs.length; i++) {
        const token = launchArgs[i];
        if (token === "--exe") {
          const value = launchArgs[i + 1];
          if (!value) {
            console.error("Error: --exe requires a path");
            process.exit(1);
          }
          executablePath = value;
          i++;
          continue;
        }
        if (!workspacePath) {
          workspacePath = token;
          continue;
        }
        console.error(`Error: unexpected argument for launch: ${token}`);
        process.exit(1);
      }

      console.log("[autoag] Launching Antigravity with --remote-debugging-port=9222...");
      if (workspacePath) {
        console.log(`[autoag] Workspace: ${workspacePath}`);
      }

      const result = await launchAntigravity({
        executablePath,
        workspacePath,
      });

      console.log(`[autoag] Launch command: ${result.command} ${result.args.join(" ")}`);
      if (result.title) {
        console.log(`[autoag] Workbench ready: "${result.title}"`);
      } else {
        console.log("[autoag] Launch started. Workbench detection timed out.");
      }
      process.exit(0);
    }

    const client = await connectToWorkbench(title);

    try {
      switch (command) {
        case "new": {
          console.log("[autoag] Opening a new Antigravity window...");
          const newTitle = await newWindow(client);
          console.log(`[autoag] New window opened: "${newTitle}"`);
          break;
        }

        case "chat": {
          console.log("[autoag] Starting a new chat session...");
          const ok = await newChat(client);
          if (ok) {
            console.log("[autoag] New chat opened successfully.");
          } else {
            console.error(
              "[autoag] Failed to open new chat. Button not found.",
            );
            process.exit(1);
          }
          break;
        }

        case "close": {
          console.log("[autoag] Closing current window...");
          await closeWindow(client);
          console.log("[autoag] Window close request sent.");
          break;
        }
        case "model": {
          const name = args.slice(1).join(" ");
          if (!name) {
            console.error("Error: model name is required");
            console.error('  autoag model "Gemini 3 Flash"');
            process.exit(1);
          }
          console.log(`[autoag] Switching model to: ${name}`);
          const ok = await switchModel(client, name);
          if (ok) {
            console.log("[autoag] Model switched successfully.");
          } else {
            console.error("[autoag] Failed to switch model. Target not found.");
            process.exit(1);
          }
          break;
        }

        case "mode": {
          const name = args.slice(1).join(" ");
          if (!name) {
            console.error("Error: mode name is required");
            console.error('  autoag mode "Fast"');
            process.exit(1);
          }
          console.log(`[autoag] Switching mode to: ${name}`);
          const ok = await switchMode(client, name);
          if (ok) {
            console.log("[autoag] Mode switched successfully.");
          } else {
            console.error("[autoag] Failed to switch mode. Target not found.");
            process.exit(1);
          }
          break;
        }

        case "input": {
          const text = args.slice(1).join(" ");
          if (!text) {
            console.error("Error: input text is required");
            console.error('  autoag input "Hello"');
            process.exit(1);
          }
          console.log(`[autoag] Injecting text: ${text}`);
          const ok = await injectText(client, text);
          if (ok) {
            console.log("[autoag] Text injected successfully.");
          } else {
            console.error(
              "[autoag] Failed to inject text. No visible editor found.",
            );
            process.exit(1);
          }
          break;
        }

        case "submit": {
          console.log("[autoag] Submitting chat...");
          const ok = await submitChat(client);
          if (ok) {
            console.log("[autoag] Chat submitted successfully.");
          } else {
            console.error(
              "[autoag] Failed to submit. No editor or submit button found.",
            );
            process.exit(1);
          }
          break;
        }

        case "wait": {
          const timeoutMin = parseInt(args[1] || "5", 10);
          console.log(
            `[autoag] Waiting for response (timeout: ${timeoutMin}min)...`,
          );
          await waitForResponse(client, timeoutMin * 60 * 1000);
          console.log("[autoag] Response complete.");
          break;
        }

        case "read": {
          const response = await readLastResponse(client);
          if (response) {
            console.log(response);
          } else {
            console.error("[autoag] No response found.");
            process.exit(1);
          }
          break;
        }

        default:
          console.error(`Unknown command: ${command}`);
          console.log(USAGE);
          process.exit(1);
      }
    } finally {
      client.close();
    }
  } catch (err) {
    console.error(
      `[autoag] Error: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  }
}

main();
