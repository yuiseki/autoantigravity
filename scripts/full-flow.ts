import { CDPClient, CDPTarget } from "../src/cdp.js";

const PORT = 9222;
const TARGET_MODEL = "Claude Sonnet 4.6";
const TARGET_MODE = "Fast";
const GREETING = "こんにちは。私はAntigravityです。よろしくお願いします！";

async function main() {
    const client = new CDPClient();

    try {
        console.log(`[START] Discovering targets on port ${PORT}...`);
        const targets = await CDPClient.discoverTargets(PORT);
        const target = targets.find((t: CDPTarget) => t.url.includes("workbench.html") && t.type === "page");

        if (!target) {
            console.error("[ERROR] Workbench target not found.");
            process.exit(1);
        }

        console.log(`[CONNECT] Connecting to: ${target.title}`);
        await client.connect(target.webSocketDebuggerUrl);

        console.log("[FLOW] Starting orchestration...");

        const flowResult = await client.evaluate(`
      (async function() {
        const SELECTORS = {
            CHAT_INPUT: 'div[role="textbox"]:not(.xterm-helper-textarea)',
            NEW_CHAT: '[aria-label*="New Chat"]',
            MODEL_BTN_KEYWORDS: ['claude', 'gemini', 'gpt', 'o1', 'o3', 'model'],
            MODE_KEYWORDS: ['planning', 'fast']
        };

        function getTargetDocs() {
            const docs = [document];
            const iframes = document.querySelectorAll('iframe');
            for (let i = 0; i < iframes.length; i++) {
                try { if (iframes[i].contentDocument) docs.push(iframes[i].contentDocument); } catch (e) {}
            }
            return docs;
        }

        function isVisible(el) {
            if (!el) return false;
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0;
        }

        async function clickByText(docs, text, partial = true) {
            for (const doc of docs) {
                const elements = Array.from(doc.querySelectorAll('button, div[role="button"], span, div.cursor-pointer'));
                const target = elements.find(el => {
                    const t = (el.textContent || '').trim();
                    return partial ? t.toLowerCase().includes(text.toLowerCase()) : t.toLowerCase() === text.toLowerCase();
                });
                if (target && isVisible(target)) {
                    target.click();
                    return true;
                }
            }
            return false;
        }

        async function newChat() {
            const docs = getTargetDocs();
            for (const doc of docs) {
                const btn = doc.querySelector(SELECTORS.NEW_CHAT);
                if (btn && isVisible(btn)) {
                    btn.click();
                    await new Promise(r => setTimeout(r, 1000));
                    // Handle potential confirmation modal (discard changes)
                    const confirmKeywords = ['discard', 'continue', 'ok', 'yes', 'start new'];
                    const buttons = Array.from(doc.querySelectorAll('button'));
                    const confirm = buttons.find(b => confirmKeywords.some(k => b.textContent.toLowerCase().includes(k)));
                    if (confirm) confirm.click();
                    return true;
                }
            }
            return false;
        }

        async function switchModel(targetModel) {
            const docs = getTargetDocs();
            for (const doc of docs) {
                const buttons = Array.from(doc.querySelectorAll('button, div[role="button"]'));
                const modelBtn = buttons.find(btn => {
                    if (!btn.hasAttribute('aria-expanded')) return false;
                    const lower = btn.textContent.toLowerCase();
                    return SELECTORS.MODEL_BTN_KEYWORDS.some(k => lower.includes(k));
                });

                if (modelBtn) {
                    modelBtn.click();
                    await new Promise(r => setTimeout(r, 1000));
                    const options = Array.from(doc.querySelectorAll('div.cursor-pointer, div[role="option"]'));
                    const option = options.find(o => o.textContent.includes(targetModel));
                    if (option) {
                        option.click();
                        return true;
                    }
                }
            }
            return false;
        }

        async function switchMode(targetMode) {
            const docs = getTargetDocs();
            for (const doc of docs) {
                // Look for elements with exact text match, prioritizing common UI elements
                const selector = 'button, div[role="button"], div.font-medium, span.text-xs';
                const elements = Array.from(doc.querySelectorAll(selector));
                const modeBtn = elements.find(b => {
                    const t = (b.textContent || '').trim();
                    return t.toLowerCase() === targetMode.toLowerCase() && isVisible(b);
                });
                if (modeBtn) {
                    modeBtn.click();
                    return true;
                }
                
                // Fallback: search all elements for exact text
                const all = Array.from(doc.querySelectorAll('*'));
                const fallback = all.find(el => (el.textContent || '').trim() === targetMode && isVisible(el));
                if (fallback) {
                    fallback.click();
                    return true;
                }
            }
            return false;
        }

        async function injectAndSubmit(msg) {
            const docs = getTargetDocs();
             // Prioritize cascade-panel for input
            const prioritized = docs.sort((a, b) => {
                const aSrc = (a.defaultView?.frameElement?.src || '');
                const bSrc = (b.defaultView?.frameElement?.src || '');
                if (aSrc.includes('cascade-panel')) return -1;
                if (bSrc.includes('cascade-panel')) return 1;
                return 0;
            });

            for (const doc of prioritized) {
                const editor = doc.querySelector(SELECTORS.CHAT_INPUT);
                if (editor && isVisible(editor)) {
                    editor.focus();
                    const selection = doc.getSelection();
                    const range = doc.createRange();
                    range.selectNodeContents(editor);
                    selection.removeAllRanges();
                    selection.addRange(range);
                    doc.execCommand('insertText', false, msg);
                    await new Promise(r => setTimeout(r, 500));
                    
                    // Submit
                    const buttons = Array.from(doc.querySelectorAll('button'));
                    const submit = buttons.find(b => {
                        const svg = b.querySelector('svg');
                        if (svg) {
                            const cls = (svg.getAttribute('class') || '') + ' ' + (b.getAttribute('class') || '');
                            if (['lucide-send', 'lucide-arrow-right', 'lucide-arrow-up'].some(c => cls.includes(c))) return true;
                        }
                        return ['send', 'submit'].includes(b.innerText.toLowerCase().trim());
                    });

                    if (submit) {
                        submit.click();
                    } else {
                        const eventInit = { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13 };
                        editor.dispatchEvent(new KeyboardEvent('keydown', eventInit));
                        editor.dispatchEvent(new KeyboardEvent('keyup', eventInit));
                    }
                    return true;
                }
            }
            return false;
        }

        console.log("-> Step 1: New Chat");
        await newChat();
        await new Promise(r => setTimeout(r, 2000));

        console.log("-> Step 2: Switch Model to " + ${JSON.stringify(TARGET_MODEL)});
        const modelOk = await switchModel(${JSON.stringify(TARGET_MODEL)});
        await new Promise(r => setTimeout(r, 1000));

        console.log("-> Step 3: Switch Mode to " + ${JSON.stringify(TARGET_MODE)});
        const modeOk = await switchMode(${JSON.stringify(TARGET_MODE)});
        await new Promise(r => setTimeout(r, 1000));

        console.log("-> Step 4: Inject Message");
        const injectOk = await injectAndSubmit(${JSON.stringify(GREETING)});

        return { 
            modelSwitched: modelOk, 
            modeSwitched: modeOk, 
            injected: injectOk 
        };
      })()
    `);

        console.log("[RESULT]", flowResult);

    } catch (err) {
        console.error(`[FATAL] ${err instanceof Error ? err.message : String(err)}`);
    } finally {
        client.close();
    }
}

main();
