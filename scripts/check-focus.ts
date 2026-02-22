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
        function getActiveInfo(doc, prefix = "") {
          const el = doc.activeElement;
          if (!el) return null;
          
          let info = {
            tag: el.tagName,
            role: el.getAttribute('role'),
            placeholder: el.getAttribute('placeholder'),
            className: el.className,
            id: el.id,
            hasShadow: !!el.shadowRoot,
            innerText: el.innerText,
            prefix
          };

          if (el.tagName === 'IFRAME') {
            try {
              const subDoc = el.contentDocument || el.contentWindow.document;
              const subInfo = getActiveInfo(subDoc, prefix + "  ");
              if (subInfo) return subInfo;
            } catch(e) {}
          }
          return info;
        }

        return getActiveInfo(document);
      })()
    `;

        console.log("Please click into the Antigravity chat box NOW... (waiting 5s)");
        await new Promise(r => setTimeout(r, 5000));
        const result = await client.evaluate(script);
        console.log("Active Element Info:", result);

    } finally {
        client.close();
    }
}
main();
