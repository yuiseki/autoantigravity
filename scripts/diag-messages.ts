import * as fs from 'fs';
import { CDPClient } from "../src/cdp.js";

async function main() {
    const client = new CDPClient();
    try {
        const targets = await CDPClient.discoverTargets(9222);
        const target = targets.find(t => t.url.includes("workbench.html") && t.type === "page");
        if (!target) {
            console.error("Workbench not found");
            return;
        }
        await client.connect(target.webSocketDebuggerUrl);
        const res = await client.evaluate(`
            (() => {
                const iframes = Array.from(document.querySelectorAll('iframe'));
                const cascade = iframes.find(f => f.src.includes('cascade-panel.html'));
                if (!cascade) return "CASCADE_NOT_FOUND";
                
                const doc = cascade.contentDocument || cascade.contentWindow.document;
                const findings = [];
                const all = Array.from(doc.querySelectorAll('*'));
                all.forEach(el => {
                    const text = (el.innerText || '').trim();
                    if (text.length > 0) {
                        findings.push({
                            tagName: el.tagName,
                            text: text.substring(0, 500),
                            fullLength: text.length,
                            classes: el.className,
                            dataAuthor: el.getAttribute('data-message-author-role')
                        });
                    }
                });
                return findings;
            })()
        `);
        fs.writeFileSync('diag_output.json', JSON.stringify(res, null, 2));
        console.log("Wrote findings to diag_output.json");
    } catch (err) {
        console.error(err);
    } finally {
        client.close();
    }
}
main();
