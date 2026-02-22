import { CDPClient } from "../src/cdp.js";

async function main() {
    const targets = await CDPClient.discoverTargets(9222);
    const target = targets.find(t => t.title === "Antigravity" && t.type === "page");
    if (!target) {
        console.log("NOT FOUND. Available titles:", targets.map(t => `"${t.title}"`).join(", "));
        process.exit(1);
    }
    console.log("Connected to:", target.title, target.id);
    const client = new CDPClient();
    await client.connect(target.webSocketDebuggerUrl);
    try {
        const res = await client.evaluate(`
            (() => {
                const docs = [document];
                const iframes = document.querySelectorAll('iframe');
                for (let i = 0; i < iframes.length; i++) {
                    try { if (iframes[i].contentDocument) docs.push(iframes[i].contentDocument); } catch(e) {}
                }
                const findings = [];
                for (const doc of docs) {
                    doc.querySelectorAll('button,[role="button"],a').forEach(el => {
                        const text = (el.textContent || '').trim().substring(0, 30);
                        const aria = el.getAttribute('aria-label');
                        const title = el.getAttribute('title');
                        const svgCls = el.querySelector('svg')?.getAttribute('class') || null;
                        const parentText = (el.parentElement?.textContent || '').trim().substring(0, 40);
                        const parentCls = el.parentElement?.className || '';
                        const grandParentCls = el.parentElement?.parentElement?.className || '';
                        if (aria || title || svgCls || text) {
                            findings.push({ text, aria, title, svgCls, parentText, parentCls, grandParentCls });
                        }
                    });
                }
                return findings;
            })()
        `);
        const arr = res as any[];
        // Print ALL entries so we can find the right button
        arr.forEach((f, i) => console.log(`[${i}]`, JSON.stringify(f)));
    } finally {
        client.close();
    }
}
main().catch(console.error);
