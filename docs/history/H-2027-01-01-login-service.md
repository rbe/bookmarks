---
id: H-2027-01-01-login-service
title: Bookmarks signs in at the login service
adrs: [ADR-0003, ADR-0006]
skills: [r-plan, r-record, r-develop, r-node, r-shell, r-review, r-security, r-privacy, r-ux-ui-design, r-api-design, r-observability, r-performance]
roadmap: []
proposals: []
---

# Bookmarks signs in at the login service

## Plan

Bookmarks on its own lets the login service `rbe/orgme-login` sign the browser in, when its image is on the machine. Out of scope: Bookmarks under OrgMe, the launcher, and `make dev`.

- rule change: [ADR-0003](../adr/ADR-0003.md): "Own login service", 2027-01-01.
- size: large, because it changes who may call the API and adds a protocol.
- boundary: `server/login-gate.mjs` decides who may pass, and only it asks `server/login-service.mjs`. The routes know nothing of the sign-in.
- pattern: the gate repeats the rules of `server/src/access/` in `rbe/orgme`, because the contract package holds no server code ([ADR-0001](../adr/ADR-0001.md) of `rbe/orgme-contract`, alternatives). It uses only Node, because the image has no npm package.
- security: two new open routes, one secret read from a folder, one new outbound address on this machine.
- privacy: no personal data. No token and no code in the log.
- ux-ui-design: a link "Abmelden", and a notice when the sign-in ends. German and English.
- api-design: no body changes. Each route except `/health` can now answer `403` and `503`, and `shared/openapi.json` says so.
- observability: one line for each failure of the service.
- performance: at most one question a minute for each token.
- plan review: `r-reviewer` reads the plan together with the code, see Review.

## Develop

- node: the language skill for the server and the page.
- shell: `scripts/login-service.sh`, the script of `rbe/orgme` with the name and the port of the app as arguments.
- Decided: the server writes the address of the service into `index.html`, because the page then needs no new route. If wrong: a route can replace it.

## Review

- security: `r-reviewer` tried odd addresses, hosts, origins, and methods against the gate, and a login service that hangs. It found no way past the gate. Fixed: too many open sign-ins could fill the browser with cookies.
- privacy: no personal data. No token and no code in the log.
- ux-ui-design: the link and the notice work with the keyboard, and the notice has the role `alert`.
- api-design: `403` and `503` were missing in `shared/openapi.json`, fixed.
- observability: each failure of the service writes one line.
- performance: one question a minute for each token, proven by a test.

Other findings, all fixed: the npm package did not ship the two new server files. [ADR-0006](../adr/ADR-0006.md) and the glossary did not name the sign-in. The start script took a silent Podman for a missing image.

Tested with the two images in a real browser: sign-in, sign-out, and the notice a minute later. Not tested on a Mac.

Gates: `make gates` passed after the last edit.

- plan: proven: the owner signs in, and a request without a sign-in is refused, `server/login-gate.test.mjs`.
- plan: proven: nothing changes under OrgMe and without the variable, `server/login-gate.test.mjs`.
- plan: proven: `make run` starts the service only with its image and on port 8445, `scripts/login-service.test.mjs`.
- plan: proven: the page shows the sign-out and the notice, `src/Login.test.tsx`.
- plan: proven: the package and the image have each server file, `scripts/package-files.test.mjs`.
- regression: none, this change fixes no fault.
