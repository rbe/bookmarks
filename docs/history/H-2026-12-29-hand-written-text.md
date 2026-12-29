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

Not invoked yet.
