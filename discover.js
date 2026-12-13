#!/usr/bin/env node
/* A terminal interface for the agents.
 *   node discover.js [project-file.json]
 * Everything is typed by you and saved to the project file after every change.
 * Press Enter to keep a value shown in [brackets]; type - to clear it.
 * Long text (a story): type or paste lines, end with a line containing only a dot,
 * or give @path/to/notes.txt to read a file. */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const CDH = require('./agents');

const FILE = path.resolve(process.argv[2] || 'discovery.json');
const rl = readline.createInterface({ input: process.stdin, terminal: false });
const lines = rl[Symbol.asyncIterator]();
const say = (s = '') => process.stdout.write(s + '\n');

let P = fs.existsSync(FILE) ? CDH.sanitizeImport(JSON.parse(fs.readFileSync(FILE, 'utf8'))) : CDH.newProject(path.basename(FILE, '.json'));
const save = () => fs.writeFileSync(FILE, JSON.stringify(P, null, 2));
let view = CDH.currentStep(P) || 'customer';

async function raw(prompt) {
  process.stdout.write(prompt);
  const { value, done } = await lines.next();
  if (done) { save(); say('\n(input ended; project saved)'); process.exit(0); }
  return value;
}
const clip = (s, n = 40) => { const t = String(s || '').replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// One value. Enter keeps the current one, "-" clears it.
async function ask(label, cur = '') {
  const a = (await raw(`${label}${cur ? ` [${clip(cur)}]` : ''}: `)).trim();
  return a === '' ? cur : a === '-' ? '' : a;
}
async function askLong(label, cur = '') {
  say(`${label}${cur ? ` (current: ${clip(cur, 60)}; Enter alone keeps it)` : ''}`);
  say('  Type or paste text, end with a line containing only ".", or give @file.txt');
  const first = await raw('> ');
  if (first.trim() === '' && cur) return cur;
  if (first.trim().startsWith('@')) { try { return fs.readFileSync(first.trim().slice(1), 'utf8').trim(); } catch (e) { say(`  Could not read that file: ${e.message}`); return cur; } }
  const out = [first];
  if (first.trim() !== '.') for (;;) { const l = await raw('> '); if (l.trim() === '.') break; out.push(l); }
  return out.filter((l, i) => !(i === 0 && l.trim() === '.')).join('\n').trim();
}
async function pick(label, items, { allowNone } = {}) {
  items.forEach((t, i) => say(`  ${i + 1}. ${clip(t, 90)}`));
  const a = (await raw(`${label}${allowNone ? ' (Enter to skip)' : ''}: `)).trim();
  if (!a) return -1;
  const n = Number(a);
  return Number.isInteger(n) && n >= 1 && n <= items.length ? n - 1 : -1;
}
const yes = async (label) => /^y/i.test((await raw(`${label} (y/n): `)).trim());

/* ---------- display ---------- */
function showTree() {
  const tag = { outcome: 'OUTCOME', moment: 'MOMENT', opportunity: 'OPPORTUNITY', solution: 'SOLUTION', assumption: 'ASSUMPTION', test: 'TEST', ideas: 'IDEAS' };
  const walk = (n, prefix, last, root) => {
    const label = `${n.target ? 'TARGET ' : ''}${tag[n.type]}${n.draft ? ' (draft)' : ''}: ${n.empty ? 'not set yet' : clip(n.text, 70)}${n.sub ? `  — ${clip(n.sub, 40)}` : ''}`;
    say(root ? label : `${prefix}${last ? '└─ ' : '├─ '}${label}`);
    n.children.forEach((c, i) => walk(c, root ? '' : prefix + (last ? '   ' : '│  '), i === n.children.length - 1, false));
  };
  walk(CDH.buildTree(P), '', true, true);
}
function show() {
  const states = CDH.stepStates(P);
  say('\n' + '='.repeat(70));
  say(`${P.name}   (${FILE})`);
  say('-'.repeat(70));
  CDH.STEPS.forEach((s, i) => say(`${states[i].state === 'done' ? '[x]' : states[i].state === 'current' ? '[>]' : '[ ]'} ${String(s.n).padStart(2)}. ${s.title}${states[i].state === 'locked' ? '   (locked)' : ''}${s.key === view ? '   <- you are here' : ''}`));
  say('-'.repeat(70));
  say('YOUR TREE'); showTree();
  say('-'.repeat(70));
  const cur = states.find((s) => s.state === 'current');
  if (!cur) { say('All ten steps are complete. Start the next round with "n", or add interviews with "3".'); return; }
  const st = CDH.STEPS[cur.n - 1];
  say(`NEXT STEP: ${st.n}. ${st.title}`);
  cur.blockers.slice(0, 6).forEach((b) => say(`  - ${b}`));
  if (cur.blockers.length > 6) say(`  ... and ${cur.blockers.length - 6} more`);
  if (!cur.blockers.length) say('  Everything is in place: type "c" to complete it.');
  const here = states.find((s) => s.key === view);
  if (here && here.key !== cur.key) say(`(You are viewing step ${here.n}. Type "${cur.n}" to go back to the next step.)`);
  here.warnings.slice(0, 4).forEach((w) => say(`  ! ${w}`));
}
function explain(step) {
  say(`\n${step.n}. ${step.title}  [${step.kind}]`);
  say(`The method: ${step.torres}`);
  say('Do: ' + step.do.join(' | '));
}

/* ---------- step wizards ---------- */
const WORK = {};

WORK.customer = async () => {
  P.customer.segment = await ask('Target customer segment', P.customer.segment);
  P.customer.valueProposition = await ask('Value you plan to offer them', P.customer.valueProposition);
  P.customer.reach = await ask('Where you will find customers to interview every week', P.customer.reach);
};

WORK.outcome = async () => {
  const o = P.outcome;
  o.businessOutcome = await ask('Business outcome you are accountable to', o.businessOutcome);
  o.behavior = await ask('Product outcome: which customer behavior?', o.behavior);
  o.metric = await ask('Measured by', o.metric);
  o.baseline = await ask('Baseline today (or "unknown, I will measure it by <date>")', o.baseline);
  o.target = await ask('Target', o.target);
  o.timeframe = await ask('By when', o.timeframe);
  o.rationale = await ask('Why should moving this behavior move the business outcome?', o.rationale);
};

WORK.interviews = async () => {
  for (;;) {
    say(`\nInterviews recorded: ${P.interviews.length}`);
    P.interviews.forEach((i, n) => say(`  ${n + 1}. ${i.label || '(unlabeled)'}, ${i.date || 'no date'}, ${(i.story || '').trim().length} characters`));
    const a = (await raw('[a]dd, [e]dit N, [d]elete N, Enter when done: ')).trim().toLowerCase();
    if (!a) return;
    if (a === 'a') { const i = CDH.addInterview(P); await editInterview(i); save(); }
    else if (/^e\s*\d+$/.test(a)) { const i = P.interviews[Number(a.slice(1)) - 1]; if (i) { await editInterview(i); save(); } }
    else if (/^d\s*\d+$/.test(a)) { const i = P.interviews[Number(a.slice(1)) - 1]; if (i && await yes('Delete it')) { const err = CDH.remove(P, 'interview', i.id); if (err) say(err); save(); } }
  }
};
async function editInterview(i) {
  i.label = await ask('Participant (anonymized, e.g. "P1, freelance designer")', i.label);
  i.date = await ask('Interview date (YYYY-MM-DD)', i.date);
  i.facts = await ask('Quick facts (optional)', i.facts);
  i.prompt = await ask('Story prompt you used ("Tell me about the last time ...")', i.prompt);
  i.story = await askLong('The story: what the customer said happened, in their words where you can', i.story);
  i.memorableQuote = await ask('Memorable quote (optional, must appear in the story)', i.memorableQuote);
}

WORK.opportunities = async () => {
  for (;;) {
    say(`\nMoments: ${P.moments.map((m, n) => `${n + 1}. ${m.name || '(unnamed)'}`).join('  ') || 'none'}`);
    say(`Opportunities: ${P.opportunities.length}`);
    const a = (await raw('[m]oment add, [o]pportunity add, [e]dit opportunity, [d]elete opportunity, Enter when done: ')).trim().toLowerCase();
    if (!a) return;
    if (a === 'm') { const m = CDH.addMoment(P); m.name = await ask('Moment of the customer experience (in order)'); save(); }
    else if (a === 'o') {
      if (!P.moments.length) { say('Add at least one moment first.'); continue; }
      if (!P.interviews.length) { say('Record interviews first.'); continue; }
      const kind = (await raw('Top-level (t) or child of another opportunity (c)? ')).trim().toLowerCase();
      let parent = '', moment = '';
      if (kind === 'c' && P.opportunities.length) { const k = await pick('Parent opportunity number', P.opportunities.map((o) => o.text)); if (k < 0) continue; parent = P.opportunities[k].id; }
      else { const k = await pick('Which moment', P.moments.map((m) => m.name)); if (k < 0) continue; moment = P.moments[k].id; }
      const o = CDH.addOpportunity(P, parent, moment);
      await editOpp(o); save();
    } else if (a === 'e') { const k = await pick('Which opportunity', P.opportunities.map((o) => o.text)); if (k >= 0) { await editOpp(P.opportunities[k]); save(); } }
    else if (a === 'd') { const k = await pick('Which opportunity', P.opportunities.map((o) => o.text)); if (k >= 0) { const err = CDH.remove(P, 'opportunity', P.opportunities[k].id); if (err) say(err); save(); } }
  }
}
async function editOpp(o) {
  o.text = await ask('Opportunity, in the customer\'s words', o.text);
  for (;;) {
    say(`  Evidence quotes so far: ${o.sources.length}`);
    if (o.sources.length && !(await yes('  Add another quote'))) break;
    const k = await pick('  From which interview', P.interviews.map((i) => `${i.label}, ${i.date}`), { allowNone: true });
    if (k < 0) break;
    const quote = await ask('  Exact quote from that interview (one line)');
    const ok = CDH.quoteInStory(quote, P.interviews[k].story);
    say(ok ? '  ✓ found in the interview' : '  ✗ NOT found in that interview. Saved anyway, but the step cannot be completed until you fix it.');
    o.sources.push({ interviewId: P.interviews[k].id, quote });
    if (!(await yes('  Add another quote'))) break;
  }
}

WORK.target = async () => {
  const opps = P.opportunities.filter((o) => (o.text || '').trim());
  for (;;) {
    const assessed = CDH.assessedIds(P);
    say(`\nAssessed on all four factors: ${assessed.length} (need at least ${CDH.APP_RULES.minAssessed}). Effort is deliberately left out.`);
    const k = await pick('Assess which opportunity (Enter when done)', opps.map((o) => `${o.text}${assessed.includes(o.id) ? '  ✓' : ''}`), { allowNone: true });
    if (k < 0) break;
    const a = (P.assessments[opps[k].id] = P.assessments[opps[k].id] || { sizing: '', market: '', company: '', customer: '' });
    a.sizing = await ask('Sizing: how many customers are affected, and how often?', a.sizing);
    a.market = await ask('Market factors: effect on your position in the market?', a.market);
    a.company = await ask('Company factors: fit with mission, vision, strategic objectives?', a.company);
    a.customer = await ask('Customer factors: how important, how satisfied with today\'s solutions?', a.customer);
    save();
  }
  const assessed = CDH.assessedIds(P);
  if (assessed.length) {
    const k = await pick('Choose your target opportunity', assessed.map((id) => CDH.byId(P.opportunities, id).text), { allowNone: true });
    if (k >= 0 && assessed[k] !== P.target.oppId) {
      if (P.target.oppId && (P.ideas.length || Object.keys(P.chosen).length)) {
        if (!(await yes('Changing the target archives your ideas, solutions, assumptions and tests as an earlier round. Continue'))) return;
        CDH.startNewCycle(P, 'target', 'Target changed by the user.');
      }
      P.target.oppId = assessed[k];
    }
  }
  P.target.rationale = await ask('Why this one, compared with the others?', P.target.rationale);
  P.target.tradeoff = await ask('What do you give up by not choosing the others?', P.target.tradeoff);
};

WORK.ideas = async () => {
  const to = CDH.byId(P.opportunities, P.target.oppId);
  say(`\nTarget opportunity: ${to ? to.text : '(none)'}`);
  for (;;) {
    P.ideas.forEach((i, n) => say(`  ${n + 1}. ${clip(i.text, 80)}`));
    const a = (await raw(`Ideas: ${P.ideas.length}. Type a new idea, "d N" to delete, Enter when done: `)).trim();
    if (!a) return;
    if (/^d\s*\d+$/i.test(a)) { const i = P.ideas[Number(a.slice(1)) - 1]; if (i) { const err = CDH.remove(P, 'idea', i.id); if (err) say(err); } }
    else CDH.addIdea(P).text = a;
    save();
  }
};

WORK.chosen = async () => {
  const ideas = P.ideas.filter((i) => (i.text || '').trim());
  say(`\nChoose exactly ${CDH.APP_RULES.chosenSolutions}. Currently chosen: ${CDH.chosenIdeas(P).length}.`);
  ideas.forEach((i, n) => say(`  ${n + 1}. ${P.chosen[i.id] ? '[chosen] ' : ''}${clip(i.text, 80)}`));
  const a = (await raw('Numbers to toggle, separated by spaces (Enter to keep): ')).trim();
  for (const t of a.split(/\s+/).filter(Boolean)) {
    const i = ideas[Number(t) - 1]; if (!i) continue;
    if (P.chosen[i.id]) { if (P.assumptions.some((x) => x.ideaId === i.id) && !(await yes(`Unselecting "${clip(i.text, 30)}" removes its assumptions and tests. Continue`))) continue; const err = CDH.setChosen(P, i.id, false); if (err) say(err); }
    else if (CDH.chosenIdeas(P).length >= CDH.APP_RULES.chosenSolutions) say('You already chose three. Unselect one first.');
    else CDH.setChosen(P, i.id, true);
  }
  for (const i of CDH.chosenIdeas(P)) P.chosen[i.id].why = await ask(`Why is "${clip(i.text, 40)}" worth testing, and how does it differ from the others?`, P.chosen[i.id].why);
};

WORK.assumptions = async () => {
  for (const i of CDH.chosenIdeas(P)) {
    say(`\n=== Solution: ${i.text}`);
    P.storyMaps[i.id] = await askLong('Story map: the steps a customer takes using it', P.storyMaps[i.id] || '');
    for (;;) {
      const mine = P.assumptions.filter((a) => a.ideaId === i.id);
      mine.forEach((a, n) => say(`  ${n + 1}. [${a.type}] ${clip(a.text, 60)} (importance ${a.importance || '?'}, evidence ${a.evidence || '?'})${a.riskiest ? ' RISKIEST' : ''}`));
      const a = (await raw('[a]dd assumption, [e]dit N, [d]elete N, Enter for the next solution: ')).trim().toLowerCase();
      if (!a) break;
      if (a === 'a') {
        const k = await pick('Type', CDH.ASSUMPTION_TYPES.map((t) => `${t.label}: ${t.ask}`)); if (k < 0) continue;
        await editAssumption(CDH.addAssumption(P, i.id, CDH.ASSUMPTION_TYPES[k].key));
      } else if (/^e\s*\d+$/.test(a)) { const x = mine[Number(a.slice(1)) - 1]; if (x) await editAssumption(x); }
      else if (/^d\s*\d+$/.test(a)) { const x = mine[Number(a.slice(1)) - 1]; if (x) { const err = CDH.remove(P, 'assumption', x.id); if (err) say(err); } }
      save();
    }
    for (const t of CDH.ASSUMPTION_TYPES) {
      if (!P.assumptions.some((a) => a.ideaId === i.id && a.type === t.key && (a.text || '').trim())) {
        const key = `${i.id}:${t.key}`; P.noneNotes[key] = await ask(`No ${t.label.toLowerCase()} assumption yet. Add one above, or say why there is none`, P.noneNotes[key] || '');
      }
    }
  }
};
async function editAssumption(a) {
  a.text = await ask('Assumption, as a belief that must be true', a.text);
  const lv = async (label, cur) => { const k = await pick(label, CDH.LEVELS); return k < 0 ? cur : CDH.LEVELS[k]; };
  a.importance = await lv('How important is it to the solution\'s success', a.importance);
  a.evidence = await lv('How much evidence do you already have', a.evidence);
  if (a.evidence && a.evidence !== 'low') a.evidenceNote = await ask('What is that evidence?', a.evidenceNote);
  a.riskiest = await yes('Mark as riskiest (test it first)');
}

WORK.tests = async () => {
  for (const a of CDH.riskiest(P)) {
    const t = (P.tests[a.id] = P.tests[a.id] || { method: '', plan: '', participants: '', successCriteria: '', writtenBefore: false, resultText: '', ranOn: '', verdict: '' });
    say(`\n=== Assumption (${a.type}): ${a.text}`);
    const k = await pick('Test method', CDH.TEST_METHODS, { allowNone: !!t.method }); if (k >= 0) t.method = CDH.TEST_METHODS[k];
    t.plan = await ask('Exactly what will you do?', t.plan);
    t.participants = await ask('With whom, or where?', t.participants);
    t.successCriteria = await ask('Success criteria (numbers or clear behavior)', t.successCriteria);
    t.writtenBefore = await yes('Did you write these criteria before running the test');
    save();
  }
};

WORK.results = async () => {
  say('Only record what really happened. Leave anything you have not run yet and come back.');
  for (const a of CDH.riskiest(P)) {
    const t = P.tests[a.id] || {};
    say(`\n=== Assumption (${a.type}): ${a.text}\n    Your criteria: ${t.successCriteria}`);
    t.resultText = await askLong('What did you observe?', t.resultText || '');
    t.ranOn = await ask('Date you ran it (YYYY-MM-DD)', t.ranOn);
    const k = await pick('Verdict against your criteria', ['supported', 'refuted', 'inconclusive'], { allowNone: !!t.verdict }); if (k >= 0) t.verdict = ['supported', 'refuted', 'inconclusive'][k];
    save();
  }
  const opts = [['refine', 'Refine it for delivery'], ['test_more', 'Test more'], ['discard', 'Discard it']];
  for (const i of CDH.chosenIdeas(P)) {
    const d = (P.decisions.perSolution[i.id] = P.decisions.perSolution[i.id] || { decision: '', rationale: '' });
    say(`\n=== Decision for: ${i.text}`);
    const k = await pick('Decision', opts.map((x) => x[1]), { allowNone: !!d.decision }); if (k >= 0) d.decision = opts[k][0];
    d.rationale = await ask('Why?', d.rationale);
  }
  const o = P.decisions.overall;
  const nm = [['refine', 'One idea is good enough: refine it for delivery'], ['new_ideas', 'Throw ideas away and generate new ones for the same target'], ['new_target', 'We cannot deliver on this opportunity: choose a new target']];
  const k = await pick('Next move for the tree', nm.map((x) => x[1]), { allowNone: !!o.choice }); if (k >= 0) o.choice = nm[k][0];
  o.rationale = await ask('Why?', o.rationale);
};

/* ---------- coach ---------- */
async function coach(key) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) { say('Set ANTHROPIC_API_KEY to use the coach (for example in PowerShell: $env:ANTHROPIC_API_KEY="sk-ant-..."). The gates work without it.'); return; }
  say(`Sending this step's text to Anthropic for the ${CDH.COACHES[key]}...`);
  try {
    const r = await CDH.runCoach(P, key, { apiKey, model: process.env.CDH_MODEL || 'claude-sonnet-5-5' });
    P.reviews[key] = r; save();
    say(`\n${r.coach}: ${r.verdict === 'ready' ? 'looks ready' : 'needs work'}\n${r.headline}`);
    (r.findings || []).forEach((f) => {
      say(`\n  [${{ must_fix: 'MUST FIX', improve: 'IMPROVE', strength: 'STRENGTH' }[f.severity] || f.severity}] ${f.where}${f.principle ? ` · ${f.principle}` : ''}`);
      if (f.quote) say(`    "${f.quote}"${f.verified === false ? '   (not found in your text; treat with care)' : ''}`);
      say(`    ${f.issue}`); if (f.suggestion) say(`    Consider: ${f.suggestion}`);
    });
    if ((r.questions || []).length) { say('\n  Ask yourself:'); r.questions.forEach((q) => say(`   - ${q}`)); }
    say('\n(Advice only: you decide.)');
  } catch (e) { say(`Coach error: ${e.message}`); }
}

/* ---------- main loop ---------- */
async function main() {
  say(`Continuous Discovery agents. Project file: ${FILE}`);
  say('Commands: w = work on this step, c = complete it, r = ask its coach, 1-10 = go to a step, a = review the whole tree,');
  say('          m = export the tree as Markdown, n = start the next round, q = quit.');
  explain(CDH.STEPS[CDH.stepIndex(view)]);
  for (;;) {
    show();
    const cmd = (await raw('\n> ')).trim().toLowerCase();
    const states = CDH.stepStates(P);
    if (cmd === 'q') { save(); say('Saved. Bye.'); process.exit(0); }
    else if (cmd === 'w' || cmd === '') { explain(CDH.STEPS[CDH.stepIndex(view)]); await WORK[view](); save(); }
    else if (cmd === 'c') {
      const err = CDH.completeStep(P, view);
      if (err) say(`\n${err}`); else { save(); say('\n✓ Step complete.'); const nxt = CDH.STEPS[CDH.stepIndex(view) + 1]; if (nxt) { view = nxt.key; explain(nxt); } }
    }
    else if (cmd === 'r') await coach(view);
    else if (cmd === 'a') await coach('tree');
    else if (/^\d+$/.test(cmd) && CDH.STEPS[Number(cmd) - 1]) {
      const s = CDH.STEPS[Number(cmd) - 1];
      if (states[Number(cmd) - 1].state === 'locked') say('\nLocked: complete the earlier steps first.'); else { view = s.key; explain(s); }
    }
    else if (cmd === 'm') { const f = FILE.replace(/\.json$/, '') + '-tree.md'; fs.writeFileSync(f, CDH.treeToMarkdown(P)); say(`\nWritten: ${f}`); }
    else if (cmd === 'n') {
      if (states[9].state !== 'done') { say('\nComplete step 10 first.'); continue; }
      const k = await pick('Next round', ['Same target, new ideas (step 6)', 'Choose a new target (step 5)']);
      if (k >= 0) { CDH.startNewCycle(P, k === 0 ? 'ideas' : 'target', P.decisions.overall.rationale); view = k === 0 ? 'ideas' : 'target'; save(); }
    }
    else say('\nUnknown command.');
    if (CDH.stepStates(P).find((s) => s.key === view).state === 'locked') view = CDH.currentStep(P) || 'customer';
  }
}
main().catch((e) => { save(); console.error(e); process.exit(1); });
