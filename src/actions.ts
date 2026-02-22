import { CDPClient, CDPTarget } from "./cdp.js";
import { getNewWindowShortcut, sleep } from "./platform.js";

const PORT = 9222;

/**
 * Connect to the Antigravity workbench target via CDP.
 * Returns a ready-to-use CDPClient.
 * @param title Optional title to filter the workbench targets.
 */
export async function connectToWorkbench(title?: string): Promise<CDPClient> {
    const client = new CDPClient();
    const targets = await CDPClient.discoverTargets(PORT);

    // Strict title match if provided
    let target = targets.find((t: CDPTarget) => {
        const isWorkbench = t.url.includes("workbench.html") && t.type === "page";
        if (!isWorkbench) return false;
        if (title) {
            // Exact match to avoid catching dev windows like "autoantigravity - Antigravity"
            return t.title === title;
        }
        return true;
    });

    // Default fallback: look for EXACT "Antigravity" first, then any workbench
    if (!target && !title) {
        target =
            targets.find(
                (t) =>
                    t.url.includes("workbench.html") &&
                    t.type === "page" &&
                    t.title === "Antigravity",
            ) ||
            targets.find(
                (t) => t.url.includes("workbench.html") && t.type === "page",
            );
    }

    if (!target) {
        throw new Error(
            title
                ? `Workbench target with exact title "${title}" not found.`
                : "Workbench target not found.",
        );
    }

    await client.connect(target.webSocketDebuggerUrl);
    // Store the target ID for surgical closing later
    (client as any)._targetId = target.id;
    return client;
}

/**
 * Open a brand‑new Antigravity OS window (Ctrl+Shift+N).
 * Waits up to `waitMs` milliseconds for a fresh workbench target to appear in CDP.
 * Returns the title of the new target, or throws if it times out.
 */
export async function newWindow(
    client: CDPClient,
    waitMs = 10_000,
): Promise<string> {
    // Snapshot the current set of workbench page IDs before opening
    const beforeTargets = await CDPClient.discoverTargets(PORT);
    const beforeIds = new Set(
        beforeTargets
            .filter((t) => t.url.includes("workbench.html") && t.type === "page")
            .map((t) => t.id),
    );

    // Windows/Linux: Ctrl+Shift+N, macOS: Cmd+Shift+N
    const shortcut = getNewWindowShortcut();
    await client.dispatchKeyEvent("keyDown", shortcut);
    await client.dispatchKeyEvent("keyUp", shortcut);

    // Poll until a new workbench page target appears
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
        await sleep(500);
        const afterTargets = await CDPClient.discoverTargets(PORT);
        const newTarget = afterTargets.find(
            (t) =>
                t.url.includes("workbench.html") &&
                t.type === "page" &&
                !beforeIds.has(t.id),
        );
        if (newTarget) {
            // Wait a bit longer for the window to finish loading and get the final title
            await sleep(3000);
            const finalTargets = await CDPClient.discoverTargets(PORT);
            const finalTarget = finalTargets.find((t) => t.id === newTarget.id);
            return finalTarget?.title || newTarget.title || newTarget.id;
        }
    }
    throw new Error("newWindow timed out waiting for new workbench target");
}

/**
 * Trigger a "New Chat" inside the current Antigravity window
 * by clicking the + (lucide-plus) button in the chat panel.
 */
export async function newChat(client: CDPClient): Promise<boolean> {
    const result = await client.evaluate(`
        (async function() {
            ${BROWSER_HELPERS}
            const docs = getTargetDocs();
            for (const doc of docs) {
                const buttons = Array.from(doc.querySelectorAll('button'));
                // Find all lucide-plus buttons, then pick the one whose parent
                // does NOT contain 'Add context' — that's the 'Start a New Conversation' button
                const plusBtns = buttons.filter(b => {
                    const svgCls = b.querySelector('svg')?.getAttribute('class') || '';
                    return svgCls.includes('lucide-plus') && isVisible(b);
                });

                // The 'New Conversation' + button has an empty parent (not the 'Add context' toolbar)
                const btn = plusBtns.find(b => {
                    const parentText = (b.parentElement?.textContent || '').trim().toLowerCase();
                    return !parentText.includes('add context');
                }) || plusBtns[plusBtns.length - 1]; // fallback: last plus button

                if (btn && isVisible(btn)) {
                    btn.click();
                    await new Promise(r => setTimeout(r, 1000));
                    return true;
                }
            }
            return false;
        })()
    `);
    return result as boolean;
}

/**
 * Close the specific Antigravity window/target we are connected to.
 */
export async function closeWindow(client: CDPClient): Promise<boolean> {
    const targetId = (client as any)._targetId;
    if (!targetId) {
        throw new Error(
            "Target ID not found on client. connection might not be a workbench.",
        );
    }

    // Use Target.closeTarget for a surgical close of this specific window
    await client.send("Target.closeTarget", { targetId });
    return true;
}

// ---------------------------------------------------------------------------
// Helper JS snippets that run inside the browser context
// ---------------------------------------------------------------------------

const BROWSER_HELPERS = `
    function getTargetDocs() {
        const docs = [];
        const iframes = document.querySelectorAll('iframe');
        for (let i = 0; i < iframes.length; i++) {
            try {
                if (iframes[i].contentDocument) docs.push(iframes[i].contentDocument);
            } catch (e) {}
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
`;

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Switch the model in Antigravity.
 */
export async function switchModel(
    client: CDPClient,
    targetModel: string,
): Promise<boolean> {
    const result = await client.evaluate(`
        (async function() {
            ${BROWSER_HELPERS}

            const MODEL_BTN_KEYWORDS = ['claude', 'gemini', 'gpt', 'o1', 'o3', 'model'];
            const docs = getTargetDocs();

            for (const doc of docs) {
                const buttons = Array.from(doc.querySelectorAll('button, div[role="button"]'));
                const modelBtn = buttons.find(btn => {
                    if (!btn.hasAttribute('aria-expanded')) return false;
                    const lower = btn.textContent.toLowerCase();
                    return MODEL_BTN_KEYWORDS.some(k => lower.includes(k));
                });

                if (modelBtn) {
                    modelBtn.click();
                    await new Promise(r => setTimeout(r, 1000));
                    const options = Array.from(doc.querySelectorAll('div.cursor-pointer, div[role="option"]'));
                    const option = options.find(o => o.textContent.includes(${JSON.stringify(targetModel)}));
                    if (option) {
                        option.click();
                        return true;
                    }
                }
            }
            return false;
        })()
    `);
    return result as boolean;
}

/**
 * Switch the mode (e.g. "Fast", "Planning") in Antigravity.
 */
export async function switchMode(
    client: CDPClient,
    targetMode: string,
): Promise<boolean> {
    const result = await client.evaluate(`
        (async function() {
            ${BROWSER_HELPERS}

            const MODES = ['fast', 'planning'];
            const docs = getTargetDocs();
            for (const doc of docs) {
                // Step 1: Find the mode toggle button in the chat toolbar.
                // It's the button showing 'Planning' or 'Fast' whose parent text
                // contains 'Add context' (it's part of the input toolbar).
                const allBtns = Array.from(doc.querySelectorAll('button'));
                const modeToggle = allBtns.find(b => {
                    const t = (b.textContent || '').trim().toLowerCase();
                    if (!MODES.some(m => t === m)) return false;
                    if (!isVisible(b)) return false;
                    // Must be in the chat toolbar (parent text contains 'Add context')
                    const grandParentText = (b.parentElement?.parentElement?.textContent || '').toLowerCase();
                    return grandParentText.includes('add context');
                });

                if (modeToggle) {
                    modeToggle.click();
                    await new Promise(r => setTimeout(r, 600));

                    // Step 2: Find the target mode in the dropdown
                    // The dropdown option heading has the mode name as its direct text
                    const allEls = Array.from(doc.querySelectorAll('p, span, div'));
                    const option = allEls.find(el => {
                        if (!isVisible(el)) return false;
                        const t = (el.textContent || '').trim();
                        return t === ${JSON.stringify(targetMode)};
                    });

                    if (option) {
                        option.click();
                        return true;
                    }
                    // Close dropdown if option not found
                    doc.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
                }
            }
            return false;
        })()
    `);
    return result as boolean;
}

/**
 * Inject text into the chat input without submitting.
 */
export async function injectText(
    client: CDPClient,
    text: string,
): Promise<boolean> {
    const result = await client.evaluate(`
        (async function() {
            ${BROWSER_HELPERS}

            const CHAT_INPUT = 'div[role="textbox"]:not(.xterm-helper-textarea)';
            const docs = getTargetDocs();

            // Prioritize cascade-panel iframe
            const prioritized = docs.sort((a, b) => {
                const aSrc = (a.defaultView?.frameElement?.src || '');
                const bSrc = (b.defaultView?.frameElement?.src || '');
                if (aSrc.includes('cascade-panel')) return -1;
                if (bSrc.includes('cascade-panel')) return 1;
                return 0;
            });

            for (const doc of prioritized) {
                const editors = Array.from(doc.querySelectorAll(CHAT_INPUT)).filter(isVisible);
                const editor = editors.at(-1);
                if (!editor) continue;

                editor.focus();
                const selection = doc.getSelection();
                const range = doc.createRange();
                range.selectNodeContents(editor);
                selection.removeAllRanges();
                selection.addRange(range);
                doc.execCommand('insertText', false, ${JSON.stringify(text)});
                return true;
            }
            return false;
        })()
    `);
    return result as boolean;
}

/**
 * Submit the current chat input (click send button or press Enter).
 */
export async function submitChat(client: CDPClient): Promise<boolean> {
    const result = await client.evaluate(`
        (async function() {
            ${BROWSER_HELPERS}

            const CHAT_INPUT = 'div[role="textbox"]:not(.xterm-helper-textarea)';
            const SUBMIT_SVG_CLASSES = ['lucide-send', 'lucide-arrow-right', 'lucide-arrow-up'];
            const docs = getTargetDocs();

            // Prioritize cascade-panel iframe
            const prioritized = docs.sort((a, b) => {
                const aSrc = (a.defaultView?.frameElement?.src || '');
                const bSrc = (b.defaultView?.frameElement?.src || '');
                if (aSrc.includes('cascade-panel')) return -1;
                if (bSrc.includes('cascade-panel')) return 1;
                return 0;
            });

            for (const doc of prioritized) {
                const editor = Array.from(doc.querySelectorAll(CHAT_INPUT)).filter(isVisible).at(-1);
                if (!editor) continue;

                const buttons = Array.from(doc.querySelectorAll('button'));
                const submit = buttons.find(b => {
                    const svg = b.querySelector('svg');
                    if (svg) {
                        const cls = (svg.getAttribute('class') || '') + ' ' + (b.getAttribute('class') || '');
                        if (SUBMIT_SVG_CLASSES.some(c => cls.includes(c))) return true;
                    }
                    return ['send', 'submit'].includes((b.innerText || '').toLowerCase().trim());
                });

                if (submit) {
                    submit.click();
                    return true;
                } else {
                    // Fallback to Enter key
                    editor.focus();
                    const eventInit = { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13 };
                    editor.dispatchEvent(new KeyboardEvent('keydown', eventInit));
                    editor.dispatchEvent(new KeyboardEvent('keyup', eventInit));
                    return true;
                }
            }
            return false;
        })()
    `);
    return result as boolean;
}

/**
 * Wait for the assistant's response to complete.
 * Polls the DOM until the streaming indicator disappears or content stabilizes.
 */
export async function waitForResponse(
    client: CDPClient,
    timeoutMs = 300_000,
): Promise<void> {
    const pollIntervalMs = 2000;
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
        const isGenerating = (await client.evaluate(`
            (function() {
                ${BROWSER_HELPERS}

                const docs = getTargetDocs();
                for (const doc of docs) {
                    const isCascade = (doc.defaultView?.frameElement?.src || '').includes('cascade-panel');

                    // Check for active stop buttons / cancel indicators
                    const stopBtn = doc.querySelector('button[aria-label*="Stop"], button[aria-label*="stop"], button[aria-label*="Cancel"]');
                    if (stopBtn && isVisible(stopBtn)) return 'generating';

                    // Check for standard spinner elements
                    const spinner = doc.querySelector('.animate-spin, [class*="loading"], [class*="spinner"]');
                    if (spinner && isVisible(spinner)) return 'generating';

                    if (isCascade) {
                        // Check for Generating or Thinking textual indicators (specifically lower opacity or small elements)
                        const textElements = doc.querySelectorAll('*');
                        for (const el of textElements) {
                            if (!isVisible(el)) continue;
                            const text = (el.textContent || '').trim().toLowerCase();
                            
                            if (text.length > 0 && text.length < 40) {
                                // Match exactly "generating...", "thinking...", "working...", "running...", "waiting..."
                                const match = text.match(/^(generating|thinking|working|running|waiting)([\.\\n\\s]*)$/i);
                                if (match) {
                                    const keyword = match[1].toLowerCase();
                                    if (keyword === 'waiting') return 'waiting';
                                    return 'generating'; 
                                }
                            }
                        }
                    }
                }
                return 'idle';
            })()
        `)) as string;

        if (isGenerating === 'waiting') {
            throw new Error("WAITING_FOR_USER_INPUT");
        } else if (isGenerating === 'idle') {
            return; // No generating indicator found, return immediately
        }

        await new Promise((r) => setTimeout(r, pollIntervalMs));
    }

    throw new Error(`waitForResponse timed out after ${timeoutMs}ms`);
}

/**
 * Read the last assistant response from the chat.
 * Returns the text content of the most recent response.
 */
export async function readLastResponse(client: CDPClient): Promise<string> {
    const result = await client.evaluate(`
        (function() {
            ${BROWSER_HELPERS}

            const docs = getTargetDocs();
            const NOISE_PATTERNS = [
                /ask anything/i, /add context/i, /conversation mode/i, /workflows/i, /mentions/i, /media/i, /^send$/i,
                /thinking/i, /claude/i, /gemini/i, /gpt/i, /o1/i, /o3/i, /deepseek/i, /sonar/i,
                /\(high\)/i, /\(low\)/i, /\(thinking\)/i, /thought for/i, /analyzed/i,
            ];

            function isNoiseText(text) {
                const t = (text || '').trim();
                if (!t) return true;
                if (/^ask anything/i.test(t)) return true;
                
                const tLower = t.toLowerCase();
                if (tLower.includes('(thinking)')) return true;
                if (tLower.startsWith('thought for')) return true;

                // Model status patterns: "Model Name 1.2 (Status)"
                const modelNames = /claude|gemini|gpt|o1|o3|deepseek|sonar/i;
                if (modelNames.test(tLower) && t.length < 60) {
                    if (/\d\.\d|pro|flash|high|low|new|thought/i.test(tLower)) return true;
                    // If it matches exactly one of the model names and is very short
                    const clean = tLower.replace(/[\(\)\d\.\s]/g, '');
                    if (['claude', 'gemini', 'gpt', 'o1', 'o3', 'deepseek', 'sonar'].includes(clean)) return true;
                }

                const hits = NOISE_PATTERNS.filter(p => p.test(t)).length;
                return hits >= 2;
            }

            function hasComposer(el) {
                return !!el.querySelector('div[role="textbox"]:not(.xterm-helper-textarea), textarea, input');
            }

            function isInsideComposer(el) {
                return !!el.closest?.('div[role="textbox"]:not(.xterm-helper-textarea)');
            }

            function isInTransientUi(el) {
                return !!el.closest?.('[role="listbox"], [role="option"], [role="menu"], [role="dialog"], [class*="dropdown"], [class*="popover"], [class*="menu"]');
            }

            function getElementText(el) {
                // Prefer innerText to preserve line breaks and visible text only.
                return ((el.innerText || el.textContent || '') + '').trim();
            }

            function looksLikeMessageCandidate(el) {
                if (!isVisible(el)) return false;
                if (hasComposer(el)) return false;
                if (isInsideComposer(el)) return false;
                if (isInTransientUi(el)) return false;

                const text = getElementText(el);
                if (!text) return false;
                if (text.length < 8) return false;
                if (isNoiseText(text)) return false;

                // Large containers that include toolbars/menus tend to include many controls.
                const controls = el.querySelectorAll('button, input, textarea, [role="button"]').length;
                if (controls > 8) return false;

                // Exclude parents that mostly wrap another more specific message node.
                const nested = el.querySelector('[data-message-author-role="assistant"], [class*="markdown"], article, .prose, [class*="prose"]');
                if (nested && nested !== el) {
                    const nestedText = getElementText(nested);
                    if (nestedText && nestedText.length >= Math.min(text.length, 20)) {
                        return false;
                    }
                }

                return true;
            }

            function looksLikeContentBlock(el, composerTop) {
                if (!isVisible(el)) return false;
                if (isInsideComposer(el)) return false;
                if (isInTransientUi(el)) return false;

                const text = getElementText(el);
                if (!text) return false;
                if (text.length < 16) return false;
                if (isNoiseText(text)) return false;

                const rect = el.getBoundingClientRect();
                if (rect.width < 80 || rect.height < 12) return false;
                if (composerTop !== null && rect.bottom > composerTop + 8) return false;

                const controls = el.querySelectorAll('button, input, textarea, [role="button"]').length;
                if (controls > 3) return false;

                return true;
            }

            function extractMessageText(el) {
                const preferred = [
                    '.leading-relaxed.select-text:not(.opacity-70)',
                    '[data-message-content]',
                    '[class*="markdown"]',
                    '[class*="prose"]',
                    '.prose',
                    'article',
                ];
                for (const sel of preferred) {
                    const sub = el.matches?.(sel) ? el : el.querySelector(sel);
                    if (sub && isVisible(sub)) {
                        const text = getElementText(sub);
                        if (text && !isNoiseText(text)) return text;
                    }
                }
                return getElementText(el);
            }

            // Prioritize cascade-panel iframe where chat typically lives.
            const prioritized = docs.sort((a, b) => {
                const aSrc = (a.defaultView?.frameElement?.src || '');
                const bSrc = (b.defaultView?.frameElement?.src || '');
                if (aSrc.includes('cascade-panel')) return -1;
                if (bSrc.includes('cascade-panel')) return 1;
                return 0;
            });

            for (const doc of prioritized) {
                const composerEl = doc.querySelector('div[role="textbox"]:not(.xterm-helper-textarea)');
                const composerTop =
                    composerEl && isVisible(composerEl)
                        ? composerEl.getBoundingClientRect().top
                        : null;

                // Priority 1: Completion messages in notify-user-container
                let latestNotify = null;
                const notifyContainers = Array.from(doc.querySelectorAll('.notify-user-container'));
                if (notifyContainers.length > 0) {
                    const notify = notifyContainers[notifyContainers.length - 1];
                    if (isVisible(notify)) {
                        latestNotify = notify;
                    }
                }

                let latestConventional = null;

                const strictSelectors = [
                    '[data-message-author-role="assistant"]',
                    '[data-testid*="assistant"]',
                    '[aria-label*="assistant"]',
                    '[class*="assistant-message"]',
                    '[class*="assistantMessage"]',
                ];

                for (const sel of strictSelectors) {
                    const strict = Array.from(doc.querySelectorAll(sel)).filter(looksLikeMessageCandidate);
                    if (strict.length > 0) {
                        latestConventional = strict[strict.length - 1];
                        break;
                    }
                }

                // Fallback 1: message-content / markdown / prose blocks even if no assistant class exists.
                if (!latestConventional) {
                    const contentSelectors = [
                        '.leading-relaxed.select-text:not(.opacity-70)',
                        '[data-message-content]',
                        '[class*="markdown"]',
                        '[class*="prose"]',
                        '.prose',
                        'article'
                    ];
                    const contentCandidates = Array.from(
                        new Set(
                            contentSelectors.flatMap((sel) =>
                                Array.from(doc.querySelectorAll(sel)),
                            ),
                        ),
                    ).filter((el) => looksLikeContentBlock(el, composerTop));

                    if (contentCandidates.length > 0) {
                        latestConventional = contentCandidates[contentCandidates.length - 1];
                    }
                }

                // Fallback: broader selectors, but aggressively filtered.
                if (!latestConventional) {
                    const broadCandidates = [
                        ...Array.from(doc.querySelectorAll('[class*="assistant"]')),
                        ...Array.from(doc.querySelectorAll('[class*="response"]')),
                        ...Array.from(doc.querySelectorAll('[class*="message"]')),
                        ...Array.from(doc.querySelectorAll('article')),
                    ];

                    const deduped = Array.from(new Set(broadCandidates));
                    const filtered = deduped.filter(looksLikeMessageCandidate);
                    if (filtered.length > 0) {
                        latestConventional = filtered[filtered.length - 1];
                    }
                }

                // Final fallback: scan generic visible blocks in reverse DOM order.
                if (!latestConventional) {
                    const genericBlocks = Array.from(
                        doc.querySelectorAll('div, section, article, p, pre, li'),
                    );
                    for (let i = genericBlocks.length - 1; i >= 0; i--) {
                        const el = genericBlocks[i];
                        if (!looksLikeContentBlock(el, composerTop)) continue;

                        // Avoid selecting wrappers when a child content block exists with similar text.
                        const childPreferred = el.querySelector(
                            '[class*="markdown"], [class*="prose"], .prose, article, p, pre',
                        );
                        if (childPreferred && childPreferred !== el && looksLikeContentBlock(childPreferred, composerTop)) {
                            const childText = getElementText(childPreferred);
                            const parentText = getElementText(el);
                            if (childText && parentText && childText.length >= Math.min(parentText.length, 20)) {
                                continue;
                            }
                        }

                        latestConventional = el;
                        break;
                    }
                }

                // Resolve which one to use based on DOM order or visual position
                if (latestNotify && latestConventional) {
                    const notifyRect = latestNotify.getBoundingClientRect();
                    const convRect = latestConventional.getBoundingClientRect();
                    
                    // compareDocumentPosition: 4 means latestConventional is AFTER latestNotify
                    let isConventionalNewer = !!(latestNotify.compareDocumentPosition(latestConventional) & Node.DOCUMENT_POSITION_FOLLOWING);
                    
                    // Or if conventional is visually lower, it is also newer
                    if (convRect.top > notifyRect.bottom) {
                        isConventionalNewer = true;
                    }

                    const target = isConventionalNewer ? latestConventional : latestNotify;
                    const text = extractMessageText(target);
                    if (text) return text;
                } else if (latestConventional) {
                    const text = extractMessageText(latestConventional);
                    if (text) return text;
                } else if (latestNotify) {
                    const text = extractMessageText(latestNotify);
                    if (text) return text;
                }
            }
            return '';
        })()
    `);
    return result as string;
}
