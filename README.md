# ATIF Visuals

Render aggregate agent-trajectory analytics as portable, accessible static visualizations. This package consumes fixed-schema counts from [ATIF Analytics](https://github.com/dramdass/atif-analytics). It never interprets raw ATIF records, transcripts, or session IDs; use [ATIF-evals](https://github.com/dramdass/atif-evals) to normalize and evaluate trajectories. Privacy coarsening takes place locally upstream, before publishing aggregates.

## Quick start

Node 20+; no runtime dependencies.

```sh
npm test
npm run demo
# Open examples/demo.html in a browser.
```

The demo uses a fictitious, deterministic snapshot, not a user's records.

The same classic JavaScript file runs in a browser or a server renderer. Copy the pinned `atif-visuals.js` and `atif-visuals.css` from this repository into your application's assets. Use the server renderer to generate markup; include CSS and the script with `defer` for native button highlighting and reset. The SVG, counts and tables remain readable without JavaScript.

```js
const V = require('./atif-visuals.js')
const snapshot = require('./examples/synthetic-flow.json')
const semantic = require('./examples/synthetic-semantic.json')
async function render() {
  if (!await V.verifySemanticDigest(snapshot, semantic)) throw new Error('Invalid or mismatched snapshots')
  return V.renderFlow(snapshot, {idPrefix: 'collaboration', headingLevel: 2})
}
```

A classic browser script exposes `ATIFVisuals` to subsequent classic scripts and auto-binds existing path tables. For dynamically inserted markup call `ATIFVisuals.bind(container)`. Use a distinct safe `idPrefix` (letters, digits, underscores and hyphens; leading letter) for each visualization instance on one page. A static worker/server may concatenate the classic script before its view-rendering code.

## Synthetic trajectory replay

```sh
npm run replay
# Open examples/replay/demo.html in your browser.
npm run test:browser
```

This runs a separate educational component which consumes only the checked-in
**synthetic manifest**, not a live user trace. Step through the human request,
agent candidate, recorded tool invocation and observation; inspect the shared
ATIF-evals response-window labels; reveal the independent verifier. The candidate
passes the visible case but fails the separate whitespace case. Switch to
human-input-only history to see why no tool or outcome evidence can be inferred.
No model, API call or hosted service is involved.

[Source fixture](examples/replay/source-chat.jsonl) · [normalized full capture](examples/replay/full.json) ·
[history projection](examples/replay/history.json) · [render manifest](examples/replay/fixture.json) ·
[deterministic fixture generator](examples/replay/build-fixture.py)

Verify fixture provenance offline in an environment with ATIF-evals v0.1.12:

```sh
python examples/replay/build-fixture.py --check
```

The generator uses the shared converter and window classifier, validates both
ATIF snapshots with Harbor's pinned model, and executes the visible and
independent cases on the same candidate. The independent check is stored outside
the ATIF capture, not fabricated as an agent tool output.

### Embed the replay

```js
const {renderReplay}=require('./atif-replay.js')
const fixture=require('./examples/replay/fixture.json')
const html=renderReplay(fixture,{idPrefix:'replay-example'})
```

Serve the returned HTML with `atif-replay.css` and a deferred classic script
`atif-replay.js`. The browser global `ATIFReplay.bindReplay(container)` can
bind dynamically inserted instances; initial instances auto-bind. The
`validateReplay(fixture)` guard checks the closed manifest, action labels,
step references and verdict values. Controls are native buttons; all recorded
events and independent evidence remain readable with scripts disabled. A
host must use only explicitly public synthetic/manually authored examples;
the manifest's synthetic marker is a declaration, not a privacy guarantee.

The browser test uses an existing Chrome binary via CDP (set `CHROME_BIN` if
needed); it checks keyboard step activation, mode switching, reset, delayed
verifier reveal and no page overflow at 320, 768 and 1440 px.

## API

| Function | Input and output |
|---|---|
| `validateFlow(snapshot)` | Returns `{ok, errors}`; checks closed labels, integer counts, denominators, privacy threshold and impossible capture/action combinations. Unsupported schemas fail closed. |
| `verifyFlowDigest(snapshot)` | Async integrity check: validates then computes SHA-256 over the canonical public payload (excludes generation timestamp and digest). Use before accepting a fetched or embedded snapshot. |
| `verifySemanticDigest(flow, semantic)` | Async companion check: verifies flow digest and matching `semantic-v2` or `semantic-v3` digest, generation metadata, coverage, intervention/intent denominators, and `semantic-v3` joint suppression alignment. |
| `validateSemantic(semantic)` | Returns `true` if `semantic` satisfies `atif-analytics/semantic-v2` (legacy) or `atif-analytics/semantic-v3` (joint `k`-anonymous `by_intent`, `formal`, and `sources` rules). |
| `renderFlow(snapshot, options)` | Two Sankey visualizations and path tables; invalid or missing input displays an unavailable state rather than fabricating paths. Options: `idPrefix`, `headingLevel` (2–6), `tableOpen` (default false). |
| `renderTopicMap(rows,total,options)` | Compact proportional SVG, one mark per input; rows have unique `id`, `count`, hexadecimal `color`. Exact counts must sum to total. Limit: 10 million marks. Options: `idPrefix`, `className`, `title`, `description`. |
| `renderStrip(rows,total,options)` | Proportional SVG strip. Rows have `count`, hexadecimal `color`; sum may not exceed denominator. Options: `className`, `description`. |
| `interventionModel/trajectoryModel(snapshot)` | Stage-local chart model from complete aggregate paths; no independently joined edge totals. |
| `layoutSankey(model)`, `renderSankey(model,options)` | Deterministic layout and chart SVG. One continuous, constant-width ribbon per complete aggregate path. Proportional edge anchors conserve exact counts; separate node cards reserve readable label space, so card height is not proportional. |
| `bind(root)` | Idempotent keyboard/click highlighting for previously rendered path tables. |

Theme with CSS custom properties `--av-ink`, `--av-quiet`, `--av-line`, `--av-accent`, `--av-bg` (or their host equivalents `--ink`, `--quiet`, `--line`, `--accent`, `--page`). Typography inherits the host. No font files are bundled. Node labels and counts remain inside minimum-height cards even for thin ribbons. The SVG is horizontally scrollable on narrow screens alongside an accessible exact-count table and reduced-motion support.

## Contract: `atif-analytics/flow-v1`

See [synthetic-flow.json](examples/synthetic-flow.json) for a complete example. Input includes aggregate `inputs`, `sessions`, `coverage`, `privacy.min_count`, `intent_resolution`, `snapshot_digest`, `semantic_digest`, `intervention` and `trajectories`.

- Intervention paths are one window each, with closed `intent`, `capture`, mutually exclusive `action`, `next_move` and aggregated `count`. The renderer checks count conservation and accepts independently supplied exact `observable` (not inferable from pooled bins). History-only and message-only are not evidence of tool activity. Verification-like calls are recorded invocations, not proof or successful completion.
- Trajectory paths count sessions over the first N recorded human inputs and a terminal state. Repeated categories remain at distinct stages. End-of-capture and privacy-pooled nodes carry forward to conserve the diagram's mass; this is not additional observed behavior.
- Unknown intent, no next human input, end of capture, continuation, and suppression are separate. Paths below the threshold must be coarsened upstream. Only a single fully pooled path may be below the threshold when the entire denominator is smaller. Do not treat rendering checks as a privacy guarantee or attempt to recover suppressed counts using another snapshot.
- Aggregate path labels come from the fixed registry. Unknown labels or invalid totals fail closed. Unexpected fields or incomplete source coverage fail closed. Validation does not replace the upstream privacy review. Verify the flow digest and companion semantic digest before accepting paired snapshots; the synchronous renderer checks schema and conservation.

The plots describe recorded behavior, not causal influence, success, quality or individual contributions. Missing captures remain explicit. Keep raw and private data off the public deployment.

## Developing

The chart renderer is local, dependency-free JavaScript. Run `npm test`; deterministic synthetic fixtures cover mass conservation, repeated turns, deduplication validation, privacy thresholds, empty states, label escaping and invalid snapshots. The server-generated example also tests progressive enhancement without script-dependent content. No service credentials or network requests are required. For progressive-enhancement smoke testing with a caller-installed Playwright and Chrome, run `PLAYWRIGHT_PATH=/path/to/playwright CHROME_PATH=/path/to/chrome node tests/browser-smoke.cjs` after generating the demo. This checks 320, 390, 768 and 1440 pixel viewports, keyboard highlighting/reset, exact tables with JavaScript off, and layout overflow.

Apache-2.0 licensed.

## Project attribution validation

`validateProjects(snapshot)` checks the optional closed
`atif-analytics/projects-v1` (legacy) or `atif-analytics/projects-v2` companion, its counts and minimum-session
privacy floor. `verifyProjectDigest(snapshot, semantic)` also verifies
the two canonical digests and matching population and generation.
A host maps approved project IDs to its public case studies. The project
aggregate describes associations, not causal impact or individual sessions.


For named-project breakdown rendering, call `projectDetailsSupported(snapshot)`
after successful digest verification. It accepts only the v2 collector policy
marker `privacy.partition_support === "distinct-sessions-v1"`; v1 can still
supply top-level project totals but does not establish distinct-session support
for nested attribution/action partitions. The marker is a policy declaration
bound by the digest, not an independent privacy proof.
