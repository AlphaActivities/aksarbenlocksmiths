# Synthetic fifth client proof of concept

A working, local-only, multi-view client CRM shell. All displayed contacts, numbers, appointments, and activity are fictional. No customer records, external APIs, credentials, live app connections, or production changes.

This test page applies architecture learned from four pinned read-only client references without copying their data or private assets. It demonstrates a responsive dark-and-gold sidebar, overview metrics, a local-only leads view and a local-only schedule view.

Preview locally: serve this folder over any HTTP static server and open index.html. An external private Cloudflare preview must not be created by the generic candidate builder until it has a separately verified signed grant and independent browser acceptance, access restrictions, and receipt verification.

Files:
* index.html, accessible three-view shell
* styles.css, desktop and mobile responsive visual styling
* app.mjs, local-only page rendering and navigation
* preview.test.mjs, executable correctness and privacy assertions

Next engineering integration:
1. Have the AI generate the new file candidate objects for a specified client request.
2. Apply the new general-preview-candidate gate with a signed, separate repository grant.
3. Independently verify a clean checked-out source tree, static build, browser behavior, login controls when applicable, and mobile screens.
4. Publish only to the authorized private Cloudflare preview after successful acceptance.
5. Save signed request, candidate digest, test run, preview version and durable Supabase receipt.

No broad owner grant has been issued for future clients, so this fixture deliberately does not publish to another client's site.
