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
                const findings = [];
                const docs = [document];
                const iframes = document.querySelectorAll('iframe');
                for (let i = 0; i < iframes.length; i++) {
                    try { if (iframes[i].contentDocument) docs.push(iframes[i].contentDocument); } catch(e) {}
                }
                for (const doc of docs) {
                    const all = Array.from(doc.querySelectorAll('*'));
                    all.forEach(el => {
                        const txt = (el.textContent || '').trim();
                        // Look for elements that exactly or partially match
                        if ((txt === 'Fast' || txt === 'Planning' || txt === 'Conversation mode') && el.getBoundingClientRect().width > 0) {
                            findings.push({
                                tagName: el.tagName,
                                text: txt,
                                classes: el.className,
                                id: el.id,
                                role: el.getAttribute('role'),
                                ariaLabel: el.getAttribute('aria-label')
                            });
                        }
                    });
                }
                return findings;
            })()
        `);
        console.log(JSON.stringify(res, null, 2));
    } catch (err) {
        console.error(err);
    } finally {
        client.close();
    }
}
main();
