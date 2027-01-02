---
id: H-2027-01-02-refusal-schemas
title: The contract names the real answers of the sign-in
adrs: [ADR-0006]
skills: [r-plan, r-record, r-develop, r-node, r-review, r-security, r-privacy, r-ux-ui-design, r-api-design, r-observability, r-performance]
roadmap: []
proposals: []
---

# The contract names the real answers of the sign-in

## Plan

Since version 4.1.0, `shared/openapi.json` says that an answer `403` or `503` holds the error `unauthorized`. The server sends `foreign-host`, `foreign-origin`, or `login-service-silent`. Out of scope: the answers of the server, which do not change.

- size: small, because only the description and its types change.
- pattern: the same two schemas as in `rbe/foodie`.
- api-design: the schemas `ForeignRequest` and `LoginServiceSilent` replace `Unauthorized` at `403` and `503`.
- security, privacy, ux-ui-design, observability, performance: nothing changes.

## Develop

- node: a test checks the real answers against the contract.

## Review

- security: passed, no code of the server changed.
- privacy: passed, no data changed.
- ux-ui-design: passed, no page changed.
- api-design: passed, the contract now matches the answers.
- observability: passed, no message changed.
- performance: passed, no code of the server changed.

Gates: `make gates` passed after the last edit.

- plan: proven: the contract describes the `403` and the `503` that the server sends, `server/login-gate.test.mjs`.
- regression: proven: with the schema of version 4.2.0 the test fails, `server/login-gate.test.mjs`.
