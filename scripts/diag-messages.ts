import * as fs from 'fs';
import * as path from 'path';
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
                function getAllDocs(win) {
                    let docs = [win.document];
                    try {
                        const iframes = win.document.querySelectorAll('iframe');
                        for (let i = 0; i < iframes.length; i++) {
                            try {
                                if (iframes[i].contentWindow) {
                                    docs = docs.concat(getAllDocs(iframes[i].contentWindow));
                                }
                            } catch (e) {}
                        }
                    } catch (e) {}
                    return docs;
                }
                
                const docs = getAllDocs(window);
                const findings = [];
                const TARGET = "こんにちは、Antigravityです";
                
                for (const doc of docs) {
                    const all = Array.from(doc.querySelectorAll('*'));
                    all.forEach(el => {
                        const text = (el.innerText || '').trim();
                        if (text.includes(TARGET)) {
                            findings.push({
                                tagName: el.tagName,
                                text: text.substring(0, 500),
                                fullLength: text.length,
                                classes: el.className,
                                dataAuthor: el.getAttribute('data-message-author-role')
                            });
                        }
                    });
                }
                return findings;
            })()
        `);
        const tmpDir = path.join(process.cwd(), 'tmp');
        if (!fs.existsSync(tmpDir)) {
            fs.mkdirSync(tmpDir, { recursive: true });
        }
        fs.writeFileSync(path.join(tmpDir, 'diag_output.json'), JSON.stringify(res, null, 2));
        console.log("Wrote findings to ./tmp/diag_output.json");
    } catch (err) {
        console.error(err);
    } finally {
        client.close();
    }
}
main();
