import { CDPClient, CDPTarget } from "../src/cdp.js";

const PORT = 9222;
const TARGET_MESSAGE = "こんにちは。私はAntigravityです。よろしくお願いします！";

async function main() {
  const client = new CDPClient();

  try {
    console.log(`[START] Discovering targets on port ${PORT}...`);
    const targets = await CDPClient.discoverTargets(PORT);

    // Find the workbench target
    const target = targets.find((t: CDPTarget) =>
      t.url.includes("workbench.html") && t.type === "page"
    );

    if (!target) {
      console.error("[ERROR] Workbench target not found.");
      process.exit(1);
    }

    console.log(`[CONNECT] Connecting to: ${target.title} (${target.id})`);
    await client.connect(target.webSocketDebuggerUrl);

    console.log("[INJECT] Running refined injection script (using execCommand)...");

    // The injection script now uses execCommand('insertText') which is more reliable for Lexical/React editors
    const injectionResult = await client.evaluate(`
      (async function() {
        const SELECTORS = {
            CHAT_INPUT: 'div[role="textbox"]:not(.xterm-helper-textarea)',
            SUBMIT_BUTTON_SVG_CLASSES: ['lucide-arrow-right', 'lucide-arrow-up', 'lucide-send']
        };

        function getTargetDocs() {
            const docs = [];
            const iframes = document.querySelectorAll('iframe');
            for (let i = 0; i < iframes.length; i++) {
                // Prioritize cascade-panel as identified in reverse engineering
                if ((iframes[i].src || '').includes('cascade-panel')) {
                    try {
                        if (iframes[i].contentDocument) docs.push(iframes[i].contentDocument);
                    } catch (e) {}
                }
            }
            docs.push(document);
            return docs;
        }

        function isVisible(el) {
            if (!el) return false;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        }

        function fillEditor(doc, editor, value) {
            editor.focus();
            const selection = window.getSelection();
            const range = doc.createRange();
            range.selectNodeContents(editor);
            selection.removeAllRanges();
            selection.addRange(range);

            let inserted = false;
            try {
                // Use execCommand for better compatibility with framework-based editors
                inserted = doc.execCommand('insertText', false, value);
            } catch (e) {}

            if (!inserted) {
                // Fallback
                editor.textContent = value;
                editor.dispatchEvent(new Event('input', { bubbles: true }));
            }
            editor.dispatchEvent(new Event('change', { bubbles: true }));
        }

        function isSubmitButton(btn) {
            if (!btn || btn.disabled || !isVisible(btn)) return false;
            const svg = btn.querySelector('svg');
            if (svg) {
                const cls = (svg.getAttribute('class') || '') + ' ' + (btn.getAttribute('class') || '');
                if (SELECTORS.SUBMIT_BUTTON_SVG_CLASSES.some(c => cls.includes(c))) return true;
            }
            const txt = (btn.innerText || btn.getAttribute('aria-label') || '').trim().toLowerCase();
            return ['send', 'run', 'submit'].includes(txt);
        }

        const docs = getTargetDocs();
        for (const doc of docs) {
            const editors = Array.from(doc.querySelectorAll(SELECTORS.CHAT_INPUT)).filter(isVisible);
            const editor = editors.at(-1);
            if (!editor) continue;

            console.log("Found editor, filling...");
            fillEditor(doc, editor, ${JSON.stringify(TARGET_MESSAGE)});
            
            // Allow some time for state updates
            await new Promise(r => setTimeout(r, 500));
            
            // Try clicking submit button
            const buttons = Array.from(doc.querySelectorAll('button, [role="button"]'));
            const submit = buttons.find(isSubmitButton);
            if (submit) {
                submit.click();
                return { ok: true, method: 'click' };
            } else {
                // Fallback to Enter key
                const eventInit = { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13, which: 13 };
                editor.dispatchEvent(new KeyboardEvent('keydown', eventInit));
                editor.dispatchEvent(new KeyboardEvent('keyup', eventInit));
                return { ok: true, method: 'enter' };
            }
        }

        return { ok: false, error: 'No visible editor found' };
      })()
    `) as { ok: boolean; error?: string; method?: string };

    if (injectionResult.ok) {
      console.log(`[RESULT] SUCCESS: Injection completed via ${injectionResult.method}`);
    } else {
      console.error(`[RESULT] FAILED: ${injectionResult.error}`);
    }

  } catch (err) {
    console.error(`[FATAL] ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    client.close();
  }
}

main();
