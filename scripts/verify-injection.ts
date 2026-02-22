import { CDPClient } from "../src/cdp.js";

const PORT = 9222;

async function main() {
    const client = new CDPClient();

    try {
        const targets = await CDPClient.discoverTargets(PORT);
        const target = targets.find(t => t.url.includes("workbench.html") && t.type === "page");

        if (!target) {
            console.log("NOT_FOUND_TARGET");
            return;
        }

        await client.connect(target.webSocketDebuggerUrl);

        const checkScript = `
      (function() {
        const textToFind = "こんにちは。私はAntigravityです。";
        const allText = document.body.innerText;
        if (allText.includes(textToFind)) return "FOUND_TOP";
        
        const iframes = Array.from(document.querySelectorAll('iframe'));
        for (const iframe of iframes) {
          try {
            const doc = iframe.contentDocument || iframe.contentWindow.document;
            if (doc && doc.body.innerText.includes(textToFind)) return "FOUND_IFRAME";
          } catch(e) {}
        }

        return "NOT_FOUND_ANYWHERE";
      })()
    `;

        const result = await client.evaluate(checkScript);
        console.log(result);

    } catch (err) {
        console.error(err);
    } finally {
        client.close();
    }
}

main();
