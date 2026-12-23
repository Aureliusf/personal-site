// How the site shows each project in agent-profile.ts: its anchor, the line under its name in the
// home list, and the miniature that explains it. Projects without a miniature show their screenshot.
import { profile } from './agent-profile';

export type MiniKind = 'labels' | 'boundary' | 'match' | 'gateway' | 'callback' | 'trace';

const VIEWS: Record<string, { id: string; line: string; mini?: MiniKind }> = {
  'Agent gateway and homelab': { id: 'santa', line: 'Isolated VMs and one LiteLLM gateway for five AI agents', mini: 'gateway' },
  'Five Lean checkers, one wrong label': { id: 'lean-checkers', line: 'Testing what a formal proof leaves out', mini: 'labels' },
  SageBridge: { id: 'sagebridge', line: 'A read-only MCP server, 12 endpoints over 60 operations', mini: 'boundary' },
  'saradm.com': { id: 'saradm', line: 'Astro, React and Cloudflare, with content the client edits' },
  ResumeQuiver: { id: 'resumequiver', line: 'A YAML resume editor that runs in the browser' },
  'Invoice matching pipeline': { id: 'ap-invoices', line: 'Three records that have to agree, from 23 input formats', mini: 'match' },
};

export const projects = profile.projects.map((project) => {
  const view = VIEWS[project.name];
  if (!view) throw new Error(`Add "${project.name}" to src/data/project-views.ts`);
  return { ...project, ...view };
});

interface Upstream {
  id: string;
  title: string;
  story: string;
  mini: MiniKind;
  /** Something real from the work itself, line by line. */
  record: { caption: string; lines: string[] };
  /** The work as a branch. The project itself is the line at y 10; stops are a third apart. */
  graph: {
    lines: { d: string; mine?: boolean }[];
    stops: { text: string; at: number; kind: 'mine-stop' | 'theirs' | 'end' }[];
  };
}

const UPSTREAM: Record<string, Upstream> = {
  'Hermes Agent headless OAuth diagnosis': {
    id: 'hermes-oauth',
    title: 'The login that held startup for five minutes',
    story:
      'My gateway runs with no browser. When its token went stale, it opened a browser login anyway, waited five minutes for an answer, and left callback ports colliding. I built two local reproductions that need no live login provider, then specified how it should fail fast and which cases to test. Another contributor wrote the fix. It went from my diagnosis to merged in about a day.',
    mini: 'callback',
    record: {
      caption: 'From the gateway log in the issue',
      lines: [
        '04:29:02  authorization required',
        '04:34:02  OAuth callback timed out',
        '04:34:04  [Errno 98] Address already in use',
        '04:34:11  failed after 3 attempts',
      ],
    },
    graph: {
      lines: [{ d: 'M0 46H100', mine: true }, { d: 'M100 46H150C178 46 172 10 200 10' }],
      stops: [
        { text: 'I diagnosed it and specified the fix', at: 46, kind: 'mine-stop' },
        { text: 'Another contributor wrote it', at: 46, kind: 'theirs' },
        { text: 'Merged', at: 10, kind: 'theirs' },
      ],
    },
  },
  'Hermes Agent Langfuse tracing fork': {
    id: 'hermes-tracing',
    title: 'The tracing fork I retired',
    story:
      'I wanted one trace to follow an agent into the subagents it starts, so I forked Hermes Agent and built it. Four of my agents ran on the fork for three weeks, and its traces helped me improve a news-gathering skill that two of them share. Upstream rejected the pull request as too broad and coupled, so it was never merged. I retired the fork for upstream Hermes and LiteLLM’s own tracking, and it changed how I scope work for coding agents.',
    mini: 'trace',
    record: {
      caption: 'Four of the tests in the fork',
      lines: [
        'test_parent_trace_id_storage',
        'test_trace_ids_extracted_after_api_call',
        'test_child_generates_own_trace_id',
        'test_capture_ignores_mismatched_trace_id',
      ],
    },
    graph: {
      lines: [{ d: 'M0 10H20C48 10 42 46 70 46H200', mine: true }],
      stops: [
        { text: 'I forked it to add tracing', at: 10, kind: 'mine-stop' },
        { text: 'Four agents ran it for three weeks', at: 46, kind: 'mine-stop' },
        { text: 'Not merged, so I retired it', at: 46, kind: 'end' },
      ],
    },
  },
};

export const upstream = profile.openSource.flatMap((project) => {
  const view = UPSTREAM[project.name];
  return view ? [{ ...project, ...view }] : [];
});

export const ownRepos = profile.openSource
  .filter(({ name }) => !UPSTREAM[name])
  .map((project) => ({ ...project, id: project.name.toLowerCase() }));

export type ProjectView = (typeof projects)[number];
