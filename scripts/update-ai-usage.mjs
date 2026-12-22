// Writes src/data/ai-usage.json: tokens per day, harness and model for the last 30 full UTC days,
// added up across every machine in ~/.config/ai-usage/sources.json (see README.md). Only those
// numbers are written: no prompts, project names, machine names or file paths.
//
// Usage: node scripts/update-ai-usage.mjs            update the local file
//        node scripts/update-ai-usage.mjs --publish  commit the file straight to main on GitHub
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { OTHER_MODELS, topModels, usagePeriods } from '../src/data/usage-periods.mjs';

const REPO = 'Aureliusf/personal-site';
const FILE = 'src/data/ai-usage.json';
const DAYS = 30;
const SOURCES = path.join(homedir(), '.config/ai-usage/sources.json');

const run = (command, args, input) =>
  execFileSync(command, args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });

const FAMILIES = { gpt: 'GPT', codex: 'GPT', claude: 'Claude', gemini: 'Gemini' };
const SPELLINGS = { deepseek: 'DeepSeek', glm: 'GLM', gpt: 'GPT', subq: 'SubQ' };

// "synthetic/deepseek-ai/DeepSeek-V4.1-Flash-1017" and "deepseek-v4.1-flash-free" are both
// "DeepSeek V4.1 Flash".
function describe(id) {
  const slug = id
    .split('/')
    .at(-1)
    .toLowerCase()
    .replace(/(-(free|synthetic|low|medium|high|\d{4,}))+$/, '');
  const words = slug.replace(/(\d)-(?=\d)/g, '$1.').split('-');
  const family = FAMILIES[words[0]] ?? 'Others';
  // Not models: a provider's alias for whatever it serves now ("syn:small:text"), and the names
  // Antigravity uses inside for routing.
  if (slug.includes(':') || words.includes('orchestrator')) return { name: OTHER_MODELS, family };
  return { name: words.map((word) => SPELLINGS[word] ?? word[0].toUpperCase() + word.slice(1)).join(' '), family };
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

const since = days[0];
const until = days.at(-1);

function readT3(json) {
  const usage = JSON.parse(json);
  if (usage.sinceDay !== since || usage.untilDay !== until) throw new Error('T3 Code answered for other days');
  // T3 Code leaves out a provider until someone allows it to read that provider's usage.
  const blocked = usage.accessRequests.map(({ provider }) => provider);
  if (blocked.length > 0) throw new Error(`T3 Code is not allowed to read usage for ${blocked.join(', ')} there`);
  // "missing" means the tool isn't installed.
  const unread = usage.sources.filter(({ status }) => status !== 'ok' && status !== 'missing');
  if (unread.length > 0) throw new Error(`T3 Code could not read ${unread.length} of its sources`);
  return usage.buckets.map(({ day, provider, model, totals }) => ({
    day,
    harness: HARNESSES[provider] ?? 'Other harnesses',
    model,
    input: totals.uncachedInputTokens + totals.cachedInputTokens + totals.cacheCreationTokens,
    cached: totals.cachedInputTokens,
    output: totals.outputTokens,
  }));
}

// Each reader returns { day, harness, model, input, cached, output } per day and model, where
// input includes the cached part. A reader that can't get everything throws, since a partial
// answer would publish a wrong total.
const READERS = {
  t3({ command: [command, ...args], baseDir }) {
    const base = baseDir ? ['--base-dir', baseDir] : [];
    return readT3(run(command, [...args, 'usage', 'tokens', ...base, '--since', since, '--until', until]));
  },

  // For T3 Code before 0.1.18, which has the numbers but no command to print them.
  't3-server'({ command: [command, ...args] }) {
    return readT3(run(command, args, `SINCE, UNTIL = "${since}", "${until}"\n${T3_SERVER_SCRIPT}`));
  },

  hermes({ command: [command, ...args] }) {
    return JSON.parse(run(command, args, `SINCE, UNTIL = "${since}", "${until}"\n${HERMES_SCRIPT}`));
  },

  // LiteLLM's own daily totals, which outlive its request logs. Only the listed keys count: traffic
  // from a machine that runs T3 Code is already in that machine's numbers.
  litellm({ command: [command, ...args], keys }) {
    const list = keys.map((key) => `'${key}'`).join(', ');
    return JSON.parse(run(command, args, `
      SET default_transaction_read_only = on;
      SELECT coalesce(json_agg(t), '[]') FROM (
        SELECT d.date AS day, 'Hermes' AS harness, d.model,
               sum(d.prompt_tokens)::bigint AS input,
               sum(d.cache_read_input_tokens)::bigint AS cached,
               sum(d.completion_tokens)::bigint AS output
        FROM "LiteLLM_DailyUserSpend" d
        JOIN "LiteLLM_VerificationToken" k ON k.token = d.api_key
        WHERE k.key_alias IN (${list}) AND d.date BETWEEN '${since}' AND '${until}' AND d.model <> ''
        GROUP BY 1, 2, 3
      ) t;`));
  },
};

// Makes a one-minute, read-only token on that machine and asks its server for the same totals
// "t3 usage tokens" prints. The token never leaves the machine.
const T3_SERVER_SCRIPT = `
import base64, json, os, socket, struct, subprocess, sys
base = os.path.expanduser("~/.t3")
port = json.load(open(base + "/userdata/server-runtime.json"))["port"]
token = subprocess.run(["t3", "auth", "session", "issue", "--base-dir", base, "--scope", "diagnostics:read",
    "--ttl", "1m", "--label", "usage totals", "--token-only"], check=True, capture_output=True, text=True).stdout.strip()
sock = socket.create_connection(("127.0.0.1", port), 60)
sock.sendall(("GET /ws?orchestrationProtocol=2 HTTP/1.1\\r\\nHost: 127.0.0.1:%d\\r\\nUpgrade: websocket\\r\\n"
    "Connection: Upgrade\\r\\nSec-WebSocket-Version: 13\\r\\nSec-WebSocket-Key: %s\\r\\nAuthorization: Bearer %s\\r\\n\\r\\n"
    % (port, base64.b64encode(os.urandom(16)).decode(), token)).encode())
stream = sock.makefile("rb")
status = stream.readline()
if b" 101 " not in status: sys.exit("T3 Code refused the connection: %r" % status)
while stream.readline().strip(): pass
def send(opcode, data):
    mask = os.urandom(4)
    size = bytes([0x80 | len(data)]) if len(data) < 126 else b"\\xfe" + struct.pack(">H", len(data))
    sock.sendall(bytes([0x80 | opcode]) + size + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
send(1, json.dumps({"_tag": "Request", "id": "1", "tag": "server.getUsageSummary", "headers": [],
    "payload": {"sinceDay": SINCE, "untilDay": UNTIL, "timeZone": "UTC"}}).encode())
message = b""
while True:
    head, size = stream.read(2)
    size &= 127
    if size > 125: size = int.from_bytes(stream.read(2 if size == 126 else 8), "big")
    data = stream.read(size)
    if head & 15 == 9: send(10, data)
    if head & 15 == 8: sys.exit("T3 Code closed the connection")
    if head & 15 > 2: continue
    message += data
    if not head & 128: continue
    replies = json.loads(message)
    message = b""
    for reply in replies if isinstance(replies, list) else [replies]:
        if reply["_tag"] == "Exit":
            if reply["exit"]["_tag"] != "Success": sys.exit("T3 Code could not read usage")
            print(json.dumps(reply["exit"]["value"]))
            sys.exit()
`;

// Hermes keeps one total per session and model, or in some versions only per session. A session that
// ran past midnight is split between its days by how many replies the model wrote on each.
const HERMES_SCRIPT = `
import collections, glob, json, os, sqlite3
homes = os.path.expanduser("~/.hermes*")
out = collections.defaultdict(lambda: [0, 0, 0])
for db in glob.glob(homes + "/state.db") + glob.glob(homes + "/profiles/*/state.db"):
    con = sqlite3.connect("file:" + db + "?mode=ro", uri=True)
    for sid, model, first, last, fresh, cached, written, output in con.execute(
        "select * from (select session_id, model, first_seen, last_seen, input_tokens, cache_read_tokens,"
        " cache_write_tokens, output_tokens from session_model_usage union all"
        " select id, model, started_at, (select max(timestamp) from messages where session_id = s.id),"
        " input_tokens, cache_read_tokens, cache_write_tokens, output_tokens from sessions s"
        " where id not in (select session_id from session_model_usage))"
        " where date(last_seen, 'unixepoch') >= ? and date(first_seen, 'unixepoch') <= ?", (SINCE, UNTIL)):
        replies = con.execute(
            "select date(timestamp, 'unixepoch'), count(*) from messages where session_id = ?"
            " and role = 'assistant' and timestamp between ? and ? group by 1", (sid, first, last)).fetchall()
        if not replies:
            replies = con.execute("select date(?, 'unixepoch'), 1", (last,)).fetchall()
        total = sum(n for _, n in replies)
        for day, n in replies:
            if SINCE <= day <= UNTIL:
                for i, tokens in enumerate((fresh + cached + written, cached, output)):
                    out[day, model][i] += tokens * n / total
print(json.dumps([
    {"day": d, "harness": "Hermes", "model": m, "input": round(i), "cached": round(c), "output": round(o)}
    for (d, m), (i, c, o) in out.items()]))
`;

// One row per harness and model, since a harness can run models from any lab.
const rows = {};
const addTo = (table, { harness, model, family }) =>
  (table[`${harness}/${model}/${family}`] ??= { harness, model, family, days: days.map(() => 0) });
const cachedInput = days.map(() => 0);
const output = days.map(() => 0);
for (const source of JSON.parse(readFileSync(SOURCES, 'utf8'))) {
  let total = 0;
  try {
    for (const bucket of READERS[source.type](source)) {
      const index = days.indexOf(bucket.day);
      const { name, family } = describe(bucket.model);
      const row = addTo(rows, { harness: bucket.harness, model: name, family });
      row.days[index] += bucket.input + bucket.output;
      cachedInput[index] += bucket.cached;
      output[index] += bucket.output;
      total += bucket.input + bucket.output;
    }
    if (total === 0) throw new Error('it reported no tokens');
  } catch (error) {
    throw new Error(`Could not read usage from ${source.name}. Nothing written.`, { cause: error });
  }
  console.log(`${source.name}: ${total.toLocaleString('en-US')} tokens`);
}

// The file is public, so it names only the models the page lists. The rest become "Other models".
const named = new Set(usagePeriods(until, DAYS).flatMap((period) => topModels(Object.values(rows), period).map(({ name }) => name)));
const published = {};
for (const row of Object.values(rows)) {
  const { days: total } = addTo(published, named.has(row.model) ? row : { ...row, model: OTHER_MODELS });
  row.days.forEach((tokens, i) => (total[i] += tokens));
}
console.log(`Models named: ${[...named].sort().join(', ')}`);

const json = `${JSON.stringify({ since, until, rows: Object.values(published), cachedInput, output })}\n`;

if (!process.argv.includes('--publish')) {
  writeFileSync(new URL(`../${FILE}`, import.meta.url), json);
  console.log(`Wrote ${FILE} (${since} to ${until}).`);
} else {
  // The contents API changes this one file, whatever state the local checkout is in.
  const endpoint = `repos/${REPO}/contents/${FILE}`;
  const current = JSON.parse(run('gh', ['api', `${endpoint}?ref=main`]));
  if (Buffer.from(current.content, 'base64').toString() === json) {
    console.log('Already up to date.');
  } else {
    const body = {
      message: `chore: update AI usage to ${until}`,
      branch: 'main',
      sha: current.sha,
      content: Buffer.from(json).toString('base64'),
    };
    run('gh', ['api', '-X', 'PUT', endpoint, '--input', '-'], JSON.stringify(body));
    console.log(`Published ${since} to ${until}.`);
  }
}
