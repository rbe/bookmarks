---
id: H-2026-12-31-look-and-language
title: The board has German and English, follows the language of OrgMe, and takes its look
status: open
adrs: [ADR-0006]
skills: [r-plan, r-develop, r-review, r-record, r-node, r-ux-ui-design]
roadmap: []
proposals: []
---

# The board has German and English, follows the language of OrgMe, and takes its look

## Plan

size: normal. The owner said on 2026-12-31: "Yes, all should look the same and integrate seamless with OrgMe!". The board was English only and had its own top bar. Out of scope: a translation of the words that the owner wrote into the board.

boundary: OrgMe owns the language, the margins, the plain elements, and the `ui-` classes. The page owns its texts and only the styles that the package has no class for. Pattern: rule 9 of rbe/orgme-contract v0.16.0.

- security: no listener, no secret, no new input. Each text is a React text node.
- privacy: the browser keeps only the chosen language.
- ux-ui-design: the dialog, the empty, and the error state are in both languages.
- api-design: `navGroups` and the prop `language` are new and optional, contract rule 9 of v0.16.0. No route changes.
- observability: no new message of the server.
- performance: the texts are in the bundle, no new request. A change of the language loads nothing again.

## Develop

`r-node`. The texts are in `src/i18n.ts` for both languages. A notice is a value and not a text, so it changes with the language. On its own, the board stands in `Shell` and `Sidebar` of the package, with the switch in the foot of the bar.
Decided: without a stored choice, the language of the browser counts. If wrong: change `initialLanguage` in `src/language.ts`.

## Review

plan: met. regression: `language.test.tsx`, `i18n.test.ts`, and `ui.test.ts` prove the two languages, the prop, the switch, and the same places in both groups.
Looked at in Chromium inside OrgMe: German in light, English in dark, and English at 390 px. No page scrolls sideways. Not looked at on a Mac.
