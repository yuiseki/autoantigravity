import * as fs from 'fs';
import * as path from 'path';
import { CDPClient } from "../src/cdp.js";

async function main() {
    const client = new CDPClient();
    try {
        const targets = await CDPClient.discoverTargets(9222);
        const target = targets.find((t: any) => t.url.includes("workbench.html") && t.type === "page");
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
                
                for (const doc of docs) {
                    const all = Array.from(doc.querySelectorAll('div, span, p'));
                    all.forEach(el => {
                        const text = (el.innerText || '').trim();
                        if (text.length > 0 && text.length < 100) {
                            if (/(complete|completed|done|success|finish|完了|終わりました|generating|thinking|working|running|waiting)/i.test(text)) {
                                findings.push({
                                    tagName: el.tagName,
                                    text: text,
                                    classes: el.className,
                                    opacity: window.getComputedStyle(el).opacity,
                                    display: window.getComputedStyle(el).display
                                });
                            }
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
        fs.writeFileSync(path.join(tmpDir, 'diag_complete.json'), JSON.stringify(res, null, 2));
        console.log("Wrote completion findings to ./tmp/diag_complete.json");
    } catch (err) {
        console.error(err);
    } finally {
        client.close();
    }
}
main();
