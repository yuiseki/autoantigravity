# Antigravity CDP API Documentation

This document describes the low-level API interface for automating Antigravity via the Chrome DevTools Protocol (CDP).

## Overview

Antigravity can be controlled by connecting to its remote debugging port (default: `9222`) and sending CDP commands to the **Workbench** target.

## Discovery

To interact with Antigravity, you must first discover the correct WebSocket endpoint.

- **URL**: `http://127.0.0.1:9222/json/list`
- **Target Selection**: Search for a target where `url` includes `workbench.html` and `type` is `page`.

## Core CDP Methods

The following CDP domains and methods are utilized for automation.

### `Runtime` Domain

Used for executing JavaScript within the context of the page to find elements and trigger internal events.

- **`Runtime.evaluate`**: Executes a script.
  - **Important Flags**:
    - `userGesture: true`: Required for some interactions like focusing or clicking.
    - `awaitPromise: true`: If the script returns a Promise.
    - `returnByValue: true`: To get the result as a primitive object.

### `Input` Domain

Used for native-level simulated inputs that bypass standard DOM event limitations.

- **`Input.dispatchMouseEvent`**: Simulates mouse clicks.
  - Used to focus elements or click buttons at absolute coordinates.
- **`Input.insertText`**: Natively inserts text.
  - More reliable for simple input fields than JS property setting.
- **`Input.dispatchKeyEvent`**: Simulates keyboard actions.
  - Used for triggering `Enter` or other shortcuts.

## Interaction Patterns

### Text Injection (Refined Strategy)

Due to Antigravity's use of modern editor frameworks (Lexical/React), standard `innerText` updates are often ignored by the internal state. The most reliable method is using `execCommand`.

```javascript
// Step 1: Focus the editor
editor.focus();

// Step 2: Set Selection
const selection = window.getSelection();
const range = document.createRange();
range.selectNodeContents(editor);
selection.removeAllRanges();
selection.addRange(range);

// Step 3: Inject Text
document.execCommand('insertText', false, "Your Message Here");
```

### Context Awareness (Iframes)

The chat interface is often hosted inside an iframe with a source containing `cascade-panel`. Automation scripts must iterate through `document.querySelectorAll('iframe')` to find the correct document context.

## Selectors

Based on `selectors.js` from the Antigravity Bot:

- **Chat Input**: `div[role="textbox"]:not(.xterm-helper-textarea)`
- **Submit Button**: `button` containing an SVG with classes:
    - `lucide-arrow-right`
    - `lucide-arrow-up`
    - `lucide-send`
- **Approval Keywords**: run, approve, allow, 実行, 許可 (Used to identify action buttons).
