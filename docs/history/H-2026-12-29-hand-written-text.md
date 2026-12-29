---
id: H-2026-12-29-hand-written-text
title: The page keeps text that the owner wrote by hand
adrs: [ADR-0001]
skills: [r-develop, r-node, r-record, r-review, r-security, r-privacy, r-ux-ui-design, r-api-design, r-observability, r-performance]
roadmap: [W-2026-12-29-spr]
proposals: []
---

# The page keeps text that the owner wrote by hand

## Plan

`r-plan` was not invoked, because the roadmap row names the defect and the expected behaviour, and the owner chose on 29 December 2026 to fix it.

Declined: a save that changes only the lines of the change, because it needs a second way to write each field.

## Develop

Language skill: `r-node`. `parseDashboard` now returns the whole board: the systems, the subject headings, and each text that the page does not know. `serializeDashboard` writes all of it. The form shows the text of a system. `r-review` runs the gates.

The cause was wider than the roadmap row says. The old page also deleted comments, a text above the first system, a heading without a system, and the first of two equal keys. It changed a line `https://example.com` into the field `https`. All of these stay now.

A save still moves the unknown lines of a system below its links, and it joins two equal keys into one line.

The app has the version 2.0.1. The contract and the client did not change.

## Review

- security: no finding. No secret, no listener, and the text shows as escaped text without a link.
- privacy: no finding.
- ux-ui: 2 findings, both fixed. The keyboard reaches the text box, and the form of a system that was deleted outside the window has its own hint. A remark that `CLAUDE.md` names no UI language is older than this change and was left alone.
- api-design: no finding. No route changed.
- observability: 1 finding, fixed. An arrow in a later note ended an open comment and hid the systems between them.
- performance: 4 findings, 3 fixed. A file of 1 MB with many short notes took 19 seconds to read and save, and takes less than 0.1 seconds now. Thousands of `tags:` lines in one system stay slow: 5000 lines take 2 seconds.
- `r-reviewer`: 3 findings, all fixed with tests. A field with the name `constructor` got a wrong value, and it broke the grouping before this change too. The third one is a second `pinned:` line and a `tags:` line without a tag, which got lost.
- A temporary random test wrote and read 30000 small boards. Each second save was equal to the first one, and no hand-written line was lost.
- Rules: each test names an ADR. `README.md` describes the text by hand.
- Left alone: the page changes the form of an id, such as `my_mail` to `my-mail`, as before. [ADR-0001](../adr/ADR-0001.md) now says so.

regression: the 4 tests of `text that the owner wrote into the file by hand` in `src/BoardPage.test.tsx` failed on the old code.
