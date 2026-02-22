import { CDPClient } from "../src/cdp.js";

async function main() {
    const targets = await CDPClient.discoverTargets(9222);

    for (const t of targets) {
        if (t.type !== 'page') continue;

        const client = new CDPClient(5000);
        try {
            console.log(`--- Checking Target: ${t.title} (${t.url}) ---`);
            await client.connect(t.webSocketDebuggerUrl);

            const script = `
        (function() {
          const selector = 'div[role="textbox"]:not(.xterm-helper-textarea)';
          const el = document.querySelector(selector);
          if (el) return "FOUND_TOP: " + el.getAttribute('placeholder') + " (val: " + el.innerText + ")";
          
          const iframes = Array.from(document.querySelectorAll('iframe'));
          for (const iframe of iframes) {
            try {
              const doc = iframe.contentDocument || iframe.contentWindow.document;
              const subEl = doc.querySelector(selector);
              if (subEl) return "FOUND_IFRAME: " + subEl.getAttribute('placeholder') + " (val: " + subEl.innerText + ")";
            } catch(e) {}
          }
          return "NOT_FOUND";
        })()
      `;
            const res = await client.evaluate(script);
            console.log(`Result: ${res}`);
        } catch (e) {
            console.log(`Error: ${e instanceof Error ? e.message : String(e)}`);
        } finally {
            client.close();
        }
    }
}
main();
