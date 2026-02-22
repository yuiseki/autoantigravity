import { CDPClient } from "../src/cdp.js";

async function main() {
    const client = new CDPClient();
    try {
        const targets = await CDPClient.discoverTargets(9222);
        const target = targets.find(t => t.url.includes("workbench.html") && t.type === "page");
        if (!target) return;
        await client.connect(target.webSocketDebuggerUrl);
        const res = await client.evaluate(`
            (() => {
                const docs = [document];
                const iframes = document.querySelectorAll('iframe');
                for (let i = 0; i < iframes.length; i++) {
                    try { if (iframes[i].contentDocument) docs.push(iframes[i].contentDocument); } catch(e) {}
                }
                const findings = [];
                for (const doc of docs) {
                    const elements = doc.querySelectorAll('button, [role="button"], a');
                    elements.forEach(el => {
                        const svg = el.querySelector('svg');
                        findings.push({
                            tag: el.tagName,
                            text: (el.textContent || '').trim().substring(0, 30),
                            aria: el.getAttribute('aria-label'),
                            title: el.getAttribute('title'),
                            svgClass: svg ? svg.getAttribute('class') : null,
                            className: el.className
                        });
                    });
                }
                return findings;
            })()
        `);
        console.log(JSON.stringify(res, null, 2));
    } finally {
        client.close();
    }
}
main();
