// Writes src/data/ai-usage.json: tokens per day, harness and model for the last 30 full UTC
// days. Reads them from T3 Code, which must be running. Only those numbers leave this machine: no
// prompts, project names or file paths.
//
// Usage: node scripts/update-ai-usage.mjs            update the local file
//        node scripts/update-ai-usage.mjs --publish  commit the file straight to main on GitHub
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const REPO = 'Aureliusf/personal-site';
const FILE = 'src/data/ai-usage.json';
const DAYS = 30;

const run = (command, args, input) =>
  execFileSync(command, args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });

// Only models from these labs are named. Anything else, such as an early access model, is counted
// as "Other models".
const LABS = [
  [/^gpt-/, 'GPT', 'GPT'],
  [/^codex-/, 'GPT', 'Codex'],
  [/^claude-/, 'Claude', 'Claude'],
  [/^gemini-/, 'Gemini', 'Gemini'],
  [/^deepseek-/, 'Others', 'DeepSeek'],
  [/^glm-/, 'Others', 'GLM'],
];

// "synthetic/deepseek-ai/DeepSeek-V4.1-Flash-1017" and "deepseek-v4.1-flash-free" are both
// "DeepSeek V4.1 Flash".
function describe(id) {
  const slug = id.split('/').at(-1).toLowerCase().replace(/(-(free|low|medium|high|\d{4,}))+$/, '');
  const lab = LABS.find(([pattern]) => pattern.test(slug));
  if (!lab) return { name: 'Other models', family: 'Others' };
  const [pattern, family, label] = lab;
  const words = slug
    .replace(pattern, '')
    .replace(/(\d)-(?=\d)/g, '$1.')
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1));
  return { name: [label, ...words].join(' '), family };
}

const HARNESSES = {
  antigravity: 'Antigravity',
  claude: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  pi: 'Pi',
};

// Yesterday is the last complete day.
const days = Array.from({ length: DAYS }, (_, i) =>
  new Date(Date.now() - (DAYS - i) * 86_400_000).toISOString().slice(0, 10),
);

const t3 = path.join(homedir(), '.t3/bin/t3');
const usage = JSON.parse(run(t3, ['usage', 'tokens', '--since', days[0], '--until', days.at(-1)]));

// "missing" means the tool isn't installed. Anything else would publish a wrong total.
const unread = usage.sources.filter(({ status }) => status !== 'ok' && status !== 'missing');
if (unread.length > 0 || usage.totalTokens === 0) {
  throw new Error(`T3 Code could not read all usage (${unread.length} sources failed). Nothing written.`);
}

// One row per harness and model, since a harness can run models from any lab.
const rows = {};
const cachedInput = days.map(() => 0);
const output = days.map(() => 0);
for (const { day, provider, model, totals } of usage.buckets) {
  const index = days.indexOf(day);
  const harness = HARNESSES[provider] ?? 'Other harnesses';
  const { name, family } = describe(model);
  const row = (rows[`${harness}/${name}`] ??= { harness, model: name, family, days: days.map(() => 0) });
  row.days[index] +=
    totals.uncachedInputTokens +
    totals.cachedInputTokens +
    totals.cacheCreationTokens +
    totals.outputTokens;
  cachedInput[index] += totals.cachedInputTokens;
  output[index] += totals.outputTokens;
}

const json = `${JSON.stringify({ since: days[0], until: days.at(-1), rows: Object.values(rows), cachedInput, output })}\n`;

if (!process.argv.includes('--publish')) {
  writeFileSync(new URL(`../${FILE}`, import.meta.url), json);
  console.log(`Wrote ${FILE} (${days[0]} to ${days.at(-1)}).`);
} else {
  // The contents API changes this one file, whatever state the local checkout is in.
  const endpoint = `repos/${REPO}/contents/${FILE}`;
  const current = JSON.parse(run('gh', ['api', `${endpoint}?ref=main`]));
  if (Buffer.from(current.content, 'base64').toString() === json) {
    console.log('Already up to date.');
  } else {
    const body = {
      message: `chore: update AI usage to ${days.at(-1)}`,
      branch: 'main',
      sha: current.sha,
      content: Buffer.from(json).toString('base64'),
    };
    run('gh', ['api', '-X', 'PUT', endpoint, '--input', '-'], JSON.stringify(body));
    console.log(`Published ${days[0]} to ${days.at(-1)}.`);
  }
}
