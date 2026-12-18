# SiPod menu selector

Static site for [GitHub Pages](https://freyafeb.github.io/menu-selector/). Serve the root over HTTP or HTTPS so the browser can load the JavaScript modules and the local `menu-code-mapping.json`. No build step is required.

The API base in `subscription.js` points to SiCore **staging**. The hosting origin must be permitted by SiCore CORS. A successful submission writes to the staging database. Use a designated test subscription for live checks.

Draft selections are stored in session storage for this tab. Lookup results and subscription IDs are excluded. The final step uses the revision returned by lookup, and replacing an existing pending menu requires a separate confirmation.

Run `node --test menu.test.mjs` with Node 22.16+ to check the menu mapping, pricing and payloads offline.
