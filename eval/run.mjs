// Asks each model every question. Finished answers are skipped, so you can stop it and start it again.
// Usage: node eval/run.mjs eval/items.json opus-5.6,glm-5.4 my-answers.jsonl [rounds, default 3] [first how many questions]
// It uses the command-line apps you're already signed in to (claude, codex, agy) and Ollama. No API keys.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const MODELS = {
  'opus-5.6': ['claude', 'claude-opus-5-6'],
  'haiku-5.5': ['claude', 'claude-haiku-5-5'],
  'fable-5.2': ['claude', 'claude-fable-5-2'],
  'sonnet-5.6': ['claude', 'claude-sonnet-5-6'],
  'gpt-6.3-astra': ['codex', 'gpt-6.3-astra'],
  'gemini-4-neon': ['gemini', 'gemini-4-neon-high'],
  'glm-5.4': ['ollama', 'glm-5.4:cloud', 'high'],
  'gemma-4-31b': ['ollama', 'gemma4:31b-cloud', true],
  // Older versions, for the follow-up.
  'opus-5.5': ['claude', 'claude-opus-5-5'],
  'opus-5': ['claude', 'claude-opus-5'],
  'opus-4.7': ['claude', 'claude-opus-4-7'],
  'opus-4.6': ['claude', 'claude-opus-4-6'],
  'sonnet-5.5': ['claude', 'claude-sonnet-5-5'],
  'sonnet-5': ['claude', 'claude-sonnet-5'],
  'sonnet-4.6': ['claude', 'claude-sonnet-4-6'],
  'gpt-6.2-astra': ['codex', 'gpt-6.2-astra'],
  'gpt-6-astra': ['codex', 'gpt-6-astra'],
  'gpt-6.2-sol': ['codex', 'gpt-6.2-sol'],
};
const AT_ONCE = { claude: 8, codex: 6, gemini: 6, ollama: 6 }, LIMIT = Number(process.env.MINUTES || 10) * 60e3;
// To go faster, set AT_ONCE=14 (or whatever your plan and computer can take). Older models can need MINUTES=30.
if (process.env.AT_ONCE) for (const app in AT_ONCE) AT_ONCE[app] = Number(process.env.AT_ONCE);
// Models run from an empty folder so they can't find the answers.
const EMPTY = fs.mkdtempSync(path.join(os.tmpdir(), 'coach-eval-'));
const env = { ...process.env };
for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY']) delete env[k];

// Codex and Antigravity load your personal instruction files, which isn't fair to the others. On a Mac this hides those
// files from them. Nothing is changed on disk.
const PERSONAL = ['.codex/AGENTS.md', '.gemini/GEMINI.md', '.gemini/AGENTS.md'].map((f) => `(literal "${path.join(os.homedir(), f)}")`).join(' ');
const alone = process.platform === 'darwin' ? ['sandbox-exec', '-p', `(version 1)(allow default)(deny file-read* ${PERSONAL})`] : [];

// Antigravity has no "don't save this" option, so each question would show up as a chat. It gets a throwaway home folder
// instead, linked to the sign-in you already have, and that folder is deleted at the end.
const AGY_HOME = path.join(EMPTY, '..', `${path.basename(EMPTY)}-home`), AGY = '.gemini/antigravity-cli';
fs.mkdirSync(path.join(AGY_HOME, AGY), { recursive: true });
fs.symlinkSync(path.join(os.homedir(), AGY, 'antigravity-oauth-token'), path.join(AGY_HOME, AGY, 'antigravity-oauth-token'));

const sh = (command, input = '', extra = {}) => new Promise((resolve, reject) => {
  const [cmd, ...args] = command;
  const p = spawn(cmd, args, { cwd: EMPTY, env: { ...env, ...extra } });
  let out = '', err = '';
  const timer = setTimeout(() => p.kill('SIGTERM'), LIMIT);
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { err += d; });
  p.on('error', (e) => { clearTimeout(timer); reject(e); });
  p.on('close', () => { clearTimeout(timer); resolve({ out, err }); });
  p.stdin.end(input);
});

const ask = {
  async claude(model, q) {
    const r = await sh(['claude', '--print', '--model', model, '--effort', 'high', '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--no-session-persistence', '--output-format', 'json'], q);
    const d = JSON.parse(r.out), u = d.usage;
    if (d.is_error) throw Error(String(d.result));
    return { text: d.result, in: u.input_tokens + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), out: u.output_tokens, tools: d.num_turns > 1 ? 1 : 0 };
  },
  async codex(model, q) {
    const off = ['shell_tool', 'unified_exec', 'apps', 'plugins', 'multi_agent', 'image_generation'].flatMap((x) => ['--disable', x]);
    const r = await sh([...alone, 'codex', 'exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '-s', 'read-only', '-C', EMPTY, '-m', model, '-c', 'model_reasoning_effort=high', '-c', 'web_search=disabled', ...off, '--json', '-'], q);
    const events = r.out.split('\n').filter((l) => l[0] === '{').map((l) => JSON.parse(l));
    const done = events.filter((e) => e.type === 'item.completed').map((e) => e.item);
    const msg = done.findLast((i) => i.type === 'agent_message'), u = events.findLast((e) => e.type === 'turn.completed')?.usage;
    if (!msg || !u) throw Error(r.out + r.err);
    const used = done.filter((i) => !['agent_message', 'reasoning', 'error'].includes(i.type));
    return { text: msg.text, in: u.input_tokens, out: u.output_tokens, tools: used.length, ...(used.length && { used: used.map((i) => JSON.stringify(i).slice(0, 300)) }) };
  },
  async gemini(model, q) {
    const r = await sh([...alone, 'agy', '--no-server', '-p', `This is a question to answer, not work to plan or carry out: answer directly in your final message, without using any tools.\n\n${q}`,
      '--output-format', 'json', '--settings', '{"permissions":{"allow":[]}}', '--mode', 'plan', '--model', model], '', { HOME: AGY_HOME });
    const d = JSON.parse(r.out);
    if (d.status !== 'SUCCESS' || !d.response) throw Error(r.out);
    return { text: d.response, in: d.usage.input_tokens, out: d.usage.output_tokens, tools: d.num_turns > 1 ? 1 : 0 };
  },
  async ollama(model, q, think) {
    const r = await fetch('http://localhost:11434/api/chat', { method: 'POST', signal: AbortSignal.timeout(LIMIT), body: JSON.stringify({ model, stream: false, think, messages: [{ role: 'user', content: q }] }) });
    const d = await r.json();
    if (d.error || !d.message?.content) throw Error(d.error || 'empty answer');
    return { text: d.message.content, in: d.prompt_eval_count, out: d.eval_count, tools: 0 };
  },
};

const readable = (t) => { const s = t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1); try { JSON.parse(s); return true; } catch { return false; } };

const [file, names, out, rounds = 3, limit = Infinity] = process.argv.slice(2);
const items = JSON.parse(fs.readFileSync(file)).slice(0, Number(limit));
const done = new Set(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.text).map((r) => `${r.model}|${r.id}|${r.rep}`) : []);
const queues = {}, failed = {};
// Rounds 1 and 3 use Claude's wording, round 2 uses GPT's.
// A whole round before the next one starts, so stopping early still leaves something fair to compare.
for (let rep = 1; rep <= Number(rounds); rep++) for (const item of items) for (const name of names.split(',')) {
  if (!done.has(`${name}|${item.id}|${rep}`)) (queues[MODELS[name][0]] ??= []).push([name, item, rep]);
}

await Promise.all(Object.entries(queues).flatMap(([app, queue]) => Array.from({ length: AT_ONCE[app] }, async () => {
  while (queue.length) {
    const [name, item, rep] = queue.shift(), start = Date.now();
    if (failed[name] >= 6) continue; // six misses in a row: that model is out of quota or not set up
    let r;
    for (let tries = 0; tries < 3 && !r?.text; tries++) {
      try {
        r = await ask[app](MODELS[name][1], rep === 2 ? item.prompt_b : item.prompt, MODELS[name][2]);
        if (tries < 2 && !readable(r.text)) r = { error: 'unreadable answer', text: '' };
      } catch (e) { r = { error: String(e.message).slice(0, 300) }; }
    }
    failed[name] = r.error ? (failed[name] ?? 0) + 1 : 0;
    fs.appendFileSync(out, JSON.stringify({ model: name, id: item.id, rep, test: item.test, ms: Date.now() - start, ...r }) + '\n');
  }
})));
fs.rmSync(EMPTY, { recursive: true, force: true });
fs.rmSync(AGY_HOME, { recursive: true, force: true }); // removes the link, not your sign-in
console.log('Finished. Misses in a row at the end:', failed);
