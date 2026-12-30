---
id: H-2026-12-30-assistant-tools
title: Tools of the board for the assistant of OrgMe
adrs: [ADR-0001, ADR-0006, ADR-2026-12-30-7xt]
skills: [r-develop, r-record, r-node, r-review, r-security, r-privacy, r-ux-ui-design, r-api-design, r-observability, r-performance]
roadmap: []
proposals: []
---

# Tools of the board for the assistant of OrgMe

## Plan

The owner chose on 2026-12-30 to finish W-39 of `rbe/finanzdesk`. `r-plan` was not invoked, because rule 17 of the contract and the slice of `rbe/ernaehrung` fix the design.

## Develop

`GET /tools` lists four tools, and the routes below `/api/dashboard/systems` do the work with the parser of the page. The contract package moves to `v0.14.0`, which has the check of the tool list. node: the language skill for the changed files.

## Review

`make gates` passed. security: input checked, no secret. privacy: logs hold no board text. ux-ui-design: no screen changed. api-design: contract and routes changed together. observability: no new log line. performance: one read a request. Findings, fixed: a line separator in a tag, missing 405 answers, two old statements in [ADR-0002](../adr/ADR-0002.md) and [ADR-0006](../adr/ADR-0006.md).

regression: none, this change fixes no fault.
