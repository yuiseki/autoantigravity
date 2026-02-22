import { CDPClient } from "../src/cdp.js";

async function main() {
    const client = new CDPClient();
    try {
        const targets = await CDPClient.discoverTargets(9222);
        const target = targets.find(t => t.url.includes('workbench.html'));
        if (!target) return;
        await client.connect(target.webSocketDebuggerUrl);

        const script = `
      (function() {
        function getInfo(doc) {
          const textbox = doc.querySelector('div[role="textbox"]:not(.xterm-helper-textarea)');
          if (!textbox) return null;
          
          let container = textbox.parentElement;
          for (let i = 0; i < 5; i++) {
            if (container.querySelector('button')) break;
            container = container.parentElement;
          }
          
          return {
            textboxOuter: textbox.outerHTML,
            containerHTML: container.innerHTML
          };
        }

        let info = getInfo(document);
        if (!info) {
          const iframes = Array.from(document.querySelectorAll('iframe'));
          for (const iframe of iframes) {
            try {
              const doc = iframe.contentDocument || iframe.contentWindow.document;
              info = getInfo(doc);
              if (info) break;
            } catch(e) {}
          }
        }
        return info;
      })()
    `;

        const result = await client.evaluate(script) as any;
        if (result) {
            console.log("--- TEXTBOX ---");
            console.log(result.textboxOuter);
            console.log("\n--- CONTAINER HTML ---");
            console.log(result.containerHTML);
        } else {
            console.log("NOT_FOUND");
        }
    } finally {
        client.close();
    }
}
main();
