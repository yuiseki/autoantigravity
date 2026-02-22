# ADR 001: Automation Strategy for Antigravity

## Status
Accepted

## Context
We need a reliable way to automate Antigravity's chat interface (inputting text and submitting) to enable further integration (e.g., via a Discord bot or CLI). Previous attempts to use simple DOM property setting (`innerText`) failed because Antigravity uses a React/Lexical-based editor that tracks state independently of the DOM.

## Decision
We will use **Chrome DevTools Protocol (CDP)** as the primary automation layer, combined with **`document.execCommand('insertText')`** for text injection.

### Why CDP?
1.  **Native Control**: CDP allows for native mouse and keyboard events that are indistinguishable from real user input.
2.  **No Extension Required**: We can control the application directly via its remote debugging port, avoiding the overhead of maintaining a separate browser extension.
3.  **Target Awareness**: CDP permits easy discovery of different application parts (Workbench vs. Launchpad) and their respective iframe contexts.

### Why `execCommand` over `Input.insertText`?
While CDP's `Input.insertText` works for standard HTML inputs, Antigravity's complex editor requires internal state triggers. `document.execCommand('insertText')` is recognized by most content-editable frameworks (like Lexical and Draft.js) as a valid input source, ensuring the React state is updated correctly before submission.

## Consequences
- **Dependency**: Requires Antigravity to be launched with `--remote-debugging-port=9222`.
- **Maintenance**: Selectors (like `div[role="textbox"]`) must be monitored as the application UI evolves.
- **Portability**: The Node.js `ws` library is required for communication, making the tool cross-platform.

## Alternatives Considered
- **Direct React State Manipulation**: Too fragile and dependent on internal, obfuscated React property names.
- **UI Automation Frameworks (Selenium/Playwright)**: Overkill for this specific task and adds significant weight to the project. CDP provides the same level of control with a much smaller footprint.
