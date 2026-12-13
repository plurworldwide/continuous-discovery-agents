# Continuous Discovery Agents

Agents that walk a product person through Teresa Torres' continuous discovery method, one gated step at a time, and build their **Opportunity Solution Tree** from what they write. This repository contains the agent code only: no user interface, no sample data, no simulated customers.

**The user writes everything. The code enforces the order. The agents only review.**

> Unofficial and independent. Based on Teresa Torres' book *Continuous Discovery Habits* and her public writing at [producttalk.org](https://www.producttalk.org/opportunity-solution-trees/). Not affiliated with or endorsed by Teresa Torres or Product Talk. Descriptions here are paraphrased; read the book for the real thing.

## What is discovery, and what is continuous discovery?

Product teams do **delivery** (building and shipping) and **discovery** (deciding *what* is worth building). In *Continuous Discovery Habits*, Torres argues discovery should be a weekly habit rather than a one-off phase: at minimum, the team that builds the product talks to customers every week and runs small research activities in pursuit of one clear **desired outcome**.

Her central tool is the **Opportunity Solution Tree**:

```
Outcome                      a customer behavior your team can influence
 └─ Opportunities            unmet needs, pain points and desires heard in customer stories
     └─ Solutions            ideas for the ONE opportunity you chose
         └─ Assumption tests the smallest experiments that could prove an idea wrong
```

Her sequence: three prerequisites (a theory of your customer, a clear outcome, three to four story-based interviews), then nine steps: outcome at the top, map the opportunity space, choose a target opportunity, brainstorm solutions for it, choose three, break them into assumptions, test the riskiest, evaluate and decide. Opportunities come from customer stories, never from your own head.

## What the agents do

Ten steps in her order. **A step cannot be opened until the previous one is complete**, and it can only be completed when its requirements pass. The tree reflects every step as it is written, and the next step is always known.

| # | Step | Agent | Gate enforced in code |
| --- | --- | --- | --- |
| 1 | Customer and value proposition | Customer Coach | Segment, value, and a plan to reach customers weekly |
| 2 | Outcome | Outcome Coach | Business outcome, product outcome as customer behavior, metric, baseline, target, timeframe, causal link |
| 3 | Interviews | Interview Coach | At least 3 dated story-based interviews; stories of 200+ characters; no copies |
| 4 | Opportunity space | Opportunity Coach | Moments and opportunities; every opportunity needs an **exact quote found in a recorded interview** |
| 5 | Target | Prioritization Coach | Four-factor assessment of 2+ opportunities (effort excluded); one target |
| 6 | Ideas | Ideation Coach | 6+ ideas for the target only |
| 7 | Three solutions | Compare-and-Contrast Coach | Exactly 3, each justified |
| 8 | Assumptions | Assumption Coach | Five types covered or explained; importance and evidence rated; riskiest chosen |
| 9 | Test design | Test Design Coach | Method, plan, success criteria written *before* the test |
| 10 | Results and decision | Results Coach | Real observations; a decision per solution; the next move |
| any | Whole tree | Tree Reviewer | Advice on gaps in the chain |

Rules of the agents (full text in [AGENTS.md](AGENTS.md)):

- They can only **read** the slice of the project their step concerns and return a review. They cannot write, select or complete anything.
- Every finding must quote the user's exact words; the code flags quotes that are not in the user's text.
- They must not invent customers, quotes, numbers or results, and they suggest directions, not rewrites.
- Their verdict is advice. The gates, not the agents, decide whether a step is complete.

If an earlier step is edited so it no longer passes, every later step locks again. When a round ends, `startNewCycle` archives it (nothing is deleted) and reopens the right step.

## Use it

Node 18+, no dependencies.

```js
const CDH = require('./agents');

const project = CDH.newProject('My discovery');       // empty: you fill it from real customers
project.customer.segment = '...';                      // everything is written by the user

CDH.stepStates(project);            // [{key, state: 'done'|'current'|'locked', blockers, warnings}, ...]
CDH.validate(project, 'customer');  // what is still missing, plus advice
CDH.completeStep(project, 'customer');   // '' on success, otherwise why not; unlocks the next step
CDH.buildTree(project);             // the Opportunity Solution Tree as nested nodes
CDH.treeToMarkdown(project);        // shareable outline with the evidence quotes

// An agent review (your own Anthropic API key, sent only to api.anthropic.com):
const review = await CDH.runCoach(project, 'outcome', { apiKey: process.env.ANTHROPIC_API_KEY, model: 'claude-sonnet-5-5' });
```

The same files also load in a browser with plain `<script>` tags in this order: `framework`, `model`, `rules`, `tree`, `coach`.

| File | Purpose |
| --- | --- |
| [`discover.js`](discover.js) | The command-line tool |
| [`agents/framework.js`](agents/framework.js) | The ten steps and the rule numbers (guard-rails you can change) |
| [`agents/model.js`](agents/model.js) | The project data and safe add, remove, archive operations |
| [`agents/rules.js`](agents/rules.js) | The gates: `validate`, `stepStates`, `completeStep` |
| [`agents/tree.js`](agents/tree.js) | The tree builder and Markdown export |
| [`agents/coach.js`](agents/coach.js) | One prompt per agent, the forced JSON review, the API call, quote checking |
| [`AGENTS.md`](AGENTS.md) | Every agent's instructions, generated with `npm run prompts` |
| [`tests/workflow.test.js`](tests/workflow.test.js) | `npm test`; the fixture is placeholder text used only to exercise the rules |

## The command-line tool

```powershell
node discover.js my-project.json
```

It shows the ten steps, your tree, and the next step with what is still missing, then lets you work on a step (`w`), complete it (`c`), ask its coach (`r`), review the whole tree (`a`), jump to an earlier step (`1`-`10`), export the tree as Markdown (`m`), start the next round (`n`) or quit (`q`). Everything you type is saved to the project file after each change, so you can stop and resume. Press Enter to keep a value shown in brackets; for long text such as a story, end with a line containing only a dot, or give `@notes.txt` to read a file. Locked steps refuse to open, exactly as in the library.

The coaches need an Anthropic API key in the environment: `$env:ANTHROPIC_API_KEY="sk-ant-..."` in PowerShell. Without it, everything else works.

## Three ways to use it

1. **Through Claude Code, as the interface.** The user clones the repo, opens it in Claude Code and says "guide me through the next step". Claude Code calls the functions in `agents/`. It can read the user's answers and tell them what is missing, but it can't write their content or skip a gate. The user needs Claude Code installed. Claude Code can give each review itself by following the instructions in [AGENTS.md](AGENTS.md); `runCoach` is the alternative and needs an Anthropic API key.
2. **A developer wraps it in an app.** A developer builds a form-based page or tool on top of `agents/`. The user then just uses that page.
3. **The command-line tool above, or a script.** The user calls `newProject`, `completeStep`, `buildTree` and `runCoach` directly. That works, but it is too technical for most users.

The library does not save anything. Whoever wraps it must store the project as JSON between sessions.

## Limits

- The agents cannot talk to customers. The user runs the interviews and tests.
- The code cannot prove an interview happened. Dates, minimum story length, no duplicate stories and exact-quote evidence make invention hard, not impossible.
- Most numbers in the gates (3 interviews minimum, 6 ideas, 200 characters) are this project's guard-rails. "Three solutions" and "three to four interviews" follow Torres.
- A review sends that step's text, interview notes included, to Anthropic. Anonymize participants.
