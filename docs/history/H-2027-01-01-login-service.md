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

- rule change: ADR-0003: "Own login service", 2027-01-01.
- size: large, because it changes who may call the API and adds a protocol.
- boundary: `server/login-gate.mjs` decides who may pass, and only it asks `server/login-service.mjs`. The routes know nothing of the sign-in.
- pattern: the gate repeats the rules of `server/src/access/` in `rbe/orgme`, because the contract package holds no server code (ADR-0001 of `rbe/orgme-contract`, alternatives). It uses only Node, because the image has no npm package.
- security: two new open routes, one secret read from a folder, one new outbound address on this machine.
- privacy: no personal data. No token and no code in the log.
- ux-ui-design: a link "Abmelden", and a notice when the sign-in ends. German and English.
- api-design: no route of `shared/openapi.json` changes. `401` is already there.
- observability: one line for each failure of the service.
- performance: at most one question a minute for each token.
- plan review: `r-reviewer` reads the plan together with the code, see Review.

## Develop

- node: the language skill for the server and the page.
- shell: `scripts/login-service.sh`, the script of `rbe/orgme` with the name and the port of the app as arguments.
- Decided: the server writes the address of the service into `index.html`, because the page then needs no new route. If wrong: a route can replace it.

## Review

Not invoked yet.
