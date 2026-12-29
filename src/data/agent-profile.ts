interface AgentExperience {
  organization: string;
  role: string;
  location: string;
  dates: string;
  summary: string;
  highlights: readonly string[];
  technologies: readonly string[];
}

export interface AgentProject {
  name: string;
  description: string;
  technologies?: readonly string[];
  links?: readonly { label: string; url: string }[];
  visibility: 'public' | 'private';
  /** Where the work happened, when it was not a personal project. */
  context?: string;
  image?: { src: string; alt: string; width: number; height: number };
  /** What an engineer would ask about it, one short answer each. */
  notes?: readonly { term: string; text: string }[];
  evidence?: readonly string[];
}

interface EngineeringProject extends AgentProject {
  notes: readonly { term: string; text: string }[];
}

interface OpenSourceProject extends AgentProject {
  evidence: readonly string[];
}

const experience: readonly AgentExperience[] = [
  {
    organization: 'Melody AV',
    role: 'AI and Operations Engineering Intern',
    location: 'Miami, Florida',
    dates: 'June 2026 to July 2026',
    summary:
      'Owned the architecture, security, implementation, deployment, evaluation, and handoff of AI and automation systems for finance and operations.',
    highlights: [
      'Built SageBridge, a governed read-only MCP server whose 12 endpoints wrap 60 approved Sage 100 operations. It replaced about 15 monthly reporting requests.',
      'Built a 150-run release evaluation for AI-generated executive reports. 130 runs matched the records and totals in historical human reports.',
      'Built 16 production Claude skills and onboarded five nontechnical employees. Four became recurring users across finance, sales operations, and field service.',
      'Built an invoice matching pipeline for 23 vendor formats that removed about 26 hours of manual PO verification in its first 20 days.',
    ],
    technologies: [
      'JavaScript',
      'C#',
      '.NET',
      'Ruby',
      'n8n',
      'MCP',
      'Claude',
      'Copilot Studio',
      'Office Scripts',
      'Sage 100',
    ],
  },
  {
    organization: 'i4nm',
    role: 'Junior Web Developer',
    location: 'Leon, Spain',
    dates: 'July 2018 to April 2021',
    summary:
      'Built ERP migration and ecommerce tooling for a small web and business software company.',
    highlights: [
      'Migrated more than 150,000 sales invoices and about 10,000 customer records from VisualNT to Holded with a Python REST API utility. The team checked every customer and reconciled historical totals through year-end reports.',
      'Built and deployed a PHP inventory plugin across more than 50 WooCommerce sites. It reduced stale-inventory refunds from about 60 per month to one, a 98% reduction that removed roughly 10 to 30 support hours per month.',
    ],
    technologies: ['Python', 'PHP', 'REST APIs', 'WooCommerce', 'ERP migration'],
  },
];

// With openSource below, the single source for /projects, llms.txt, llms-full.txt, and agent-profile.json.
// Written for engineers: the problem, the decision and how it fails come before the business result.
// llms.txt lists only the first few, so the order matters.
const projects: readonly EngineeringProject[] = [
  {
    name: 'Agent gateway and homelab',
    description:
      'A UPS-backed NixOS and Libvirt host that runs five AI agents and private business software, with one LiteLLM gateway in front of the models.',
    notes: [
      { term: 'Isolation', text: 'VMs sit on isolated networks with narrow firewall routes, and each one has its own secrets.' },
      { term: 'Recovery', text: 'Services are reconciled at boot. In a drill, SSH was back 19 seconds after host boot and LiteLLM after 36.' },
      { term: 'Operations', text: 'About 110 million tokens a week for five agents. The host and LiteLLM ran 90 days without an unplanned outage. That covers those two, not every VM.' },
    ],
    technologies: ['NixOS', 'Ansible', 'QEMU/KVM', 'Libvirt', 'LiteLLM', 'PostgreSQL', 'Borg', 'Bash', 'SQLite'],
    visibility: 'private',
  },
  {
    name: 'Five Lean checkers, one wrong label',
    description:
      'Five AI models each built a Lean 4 checker for amendments to the Spanish Constitution. Every invariant held on the original text, so the next question was what the proofs did not cover.',
    notes: [
      { term: 'Test', text: 'Run the same edit twice, once labelled with the right article and once with the wrong one.' },
      { term: 'Failure', text: 'Four checkers let the caller supply the label. Three of them switched to the weaker procedure without a warning.' },
      { term: 'Cause', text: 'One theorem proves that the procedure matches the declared article. Nothing checks that the declaration matches the edit.' },
      { term: 'Better design', text: 'Derive the article from the edit, as one of the five does. Then there is no second input to disagree with the first.' },
    ],
    technologies: ['Lean 4', 'Lake', 'Nix', 'GitHub Actions'],
    links: [{ label: 'Source and results', url: 'https://github.com/Aureliusf/leanformalization-constitution-78' }],
    visibility: 'public',
  },
  {
    name: 'SageBridge',
    description:
      'A governed read-only MCP server that lets AI agents query a Sage 100 ERP. Its 12 MCP endpoints wrap 60 approved operations.',
    notes: [
      { term: 'Boundary', text: 'Agents see 12 endpoints, not the ERP. Behind them are 60 approved operations, all of them read-only.' },
      { term: 'Evals', text: '150 release-evaluation runs were compared with the records and totals in historical human reports. 130 matched.' },
      { term: 'Result', text: 'Replaced about 15 monthly reporting requests.' },
    ],
    technologies: ['MCP', 'C#', '.NET', 'Ruby', 'JavaScript', 'Sage 100'],
    visibility: 'private',
    context: 'Melody AV internship, June to July 2026',
  },
  {
    name: 'saradm.com',
    description:
      'A fashion portfolio in Astro and React, with content in Sanity, server routes on Cloudflare, and video in R2 behind Cloudflare Access.',
    notes: [
      { term: 'Architecture', text: 'Pages are built ahead of time from Sanity, so the stylist can publish without a developer. Server routes handle the contact form and the video uploads.' },
      { term: 'Uploads', text: 'The server route checks type, extension and size before a video reaches R2.' },
      { term: 'Operations', text: '99.9% measured uptime from November 2025 through February 2026, with about 1,100 monthly visitors and a Lighthouse performance score of 100.' },
    ],
    technologies: ['Astro', 'React', 'TypeScript', 'Sanity', 'Cloudflare', 'R2', 'Resend'],
    links: [
      { label: 'Live site', url: 'https://saradm.com' },
      { label: 'Source', url: 'https://github.com/Aureliusf/astro-saradm' },
      { label: 'Case study', url: '/posts/saradmcom-fashion-portfolio-site' },
    ],
    visibility: 'public',
    image: {
      src: '/images/webp/saradm-preview.webp',
      alt: 'saradm.com project gallery with six black and white fashion photographs',
      width: 800,
      height: 481,
    },
  },
  {
    name: 'ResumeQuiver',
    description:
      'A resume builder where the document is YAML, the editor is CodeMirror, and the resume stays in the browser until you ask an AI for help.',
    notes: [
      { term: 'Decision', text: 'No account and no server in the middle. Users bring their own AI key, and requests go straight from the browser to the provider.' },
      { term: 'Data', text: 'Zod validates the YAML as you type. A library keeps every bullet per role and exports only the selected ones.' },
      { term: 'When it breaks', text: 'Resume content and API keys are removed from Sentry error reports before they are sent.' },
    ],
    technologies: ['TypeScript', 'React', 'Zod', 'Vercel', 'Sentry'],
    links: [
      { label: 'Live site', url: 'https://resume-quiver.vercel.app' },
      { label: 'Source', url: 'https://github.com/Aureliusf/resumequiver' },
      { label: 'Case study', url: '/posts/resumequiver' },
    ],
    visibility: 'public',
    image: {
      src: '/images/webp/resumequiver.webp',
      alt: 'ResumeQuiver editor with a bullet library, a resume preview, and a YAML editor',
      width: 800,
      height: 481,
    },
  },
  {
    name: 'Invoice matching pipeline',
    description:
      'An n8n and JavaScript pipeline that reads 23 vendor formats and checks each invoice against its purchase order and goods receipt.',
    notes: [
      { term: 'Hard part', text: 'Twenty-three input formats, and three records that have to agree.' },
      { term: 'Limit', text: 'It never writes to the ERP on its own. AP staff review matched invoices before they are entered into Sage 100.' },
      { term: 'First 20 days', text: 'Matched 105 of 110 valid invoices without intervention, and removed about 26 hours of manual checks. Of all 150 invoices, 120 eventually completed matching.' },
    ],
    technologies: ['n8n', 'JavaScript'],
    visibility: 'private',
    context: 'Melody AV internship, June to July 2026',
  },
];

// Work on other people's projects, then small public repos. Kept apart from the main projects.
const openSource: readonly OpenSourceProject[] = [
  {
    name: 'Cua window sizing without a screenshot',
    description:
      'Made Cua, which lets AI agents use a computer, calculate the size of ordinary macOS windows instead of taking a screenshot to measure them. The median click went from 47.8 ms to 21.0 ms.',
    evidence: [
      'Timed 21 pairs of clicks on an M2 Pro, and compared both methods on seven windows: 37 to 41 ms for the screenshot, 12 to 13 ms for the math, with the same size every time',
      'Kept the screenshot for windows the math can get wrong, such as those across two displays and Open or Save dialogs',
      'The Cua team merged the change in a pull request of their own, and it shipped in Cua Driver 0.87.0. Another user had proposed the calculation in an earlier issue',
    ],
    technologies: ['Rust', 'macOS', 'Cua'],
    links: [
      { label: 'Read the post', url: '/posts/cua-window-size' },
      { label: 'My pull request', url: 'https://github.com/trycua/cua/pull/10289' },
      { label: 'Merged change', url: 'https://github.com/trycua/cua/pull/10390' },
    ],
    visibility: 'public',
  },
  {
    name: 'Hermes Agent headless OAuth diagnosis',
    description:
      'Diagnosed a stale-token bug that sent a noninteractive gateway into a browser callback flow, delaying startup by five minutes and causing callback-port collisions.',
    evidence: [
      'Built two local reproductions that required no live OAuth provider',
      'Specified fail-fast behavior and regression cases adopted by the merged fix',
      'Drove the upstream fix from production diagnosis to merge in about one day; another contributor authored the implementation',
    ],
    technologies: ['Python', 'OAuth', 'Hermes Agent', 'Regression testing'],
    links: [
      { label: 'Upstream issue', url: 'https://github.com/NousResearch/hermes-agent/issues/57836' },
      { label: 'Merged fix', url: 'https://github.com/NousResearch/hermes-agent/pull/58154' },
    ],
    visibility: 'public',
  },
  {
    name: 'Hermes Agent Langfuse tracing fork',
    description:
      'A production-tested experiment in hierarchical tracing across subagent boundaries. The fork ran on four agents for three weeks before being retired in favor of upstream Hermes and LiteLLM observability.',
    evidence: [
      'Used real traces to improve a news-gathering skill shared by two agents',
      'Implemented ContextVar propagation, locked shared initialization, explicit parent trace IDs, and graceful fallback',
      'The fork was not merged. Upstream rejected the pull request as too broad and coupled, which changed how Aurelio scopes coding-agent work',
    ],
    technologies: ['Python', 'Langfuse', 'ContextVar', 'Multi-agent tracing'],
    links: [
      { label: 'Pull request', url: 'https://github.com/NousResearch/hermes-agent/pull/1503' },
      { label: 'Source', url: 'https://github.com/Aureliusf/hermes-agent/tree/feat/langfuse-observability' },
    ],
    visibility: 'public',
  },
  {
    name: 'Syntrack',
    description:
      'A Go command-line tool that records an API quota every 30 minutes in SQLite, estimates the burn rate, and serves a small web dashboard.',
    evidence: ['Keeps history beyond the provider\'s 4-hour window', 'Prints JSON so scripts and agents can read it', 'Tests cover the dashboard\'s token check'],
    technologies: ['Go', 'SQLite', 'HTMX', 'Nix'],
    links: [{ label: 'Source', url: 'https://github.com/Aureliusf/Syntrack' }],
    visibility: 'public',
  },
  {
    name: 'prompt-chess',
    description:
      'A chess game for the terminal that opens over OpenCode while the model is thinking and closes when it is done.',
    evidence: ['Plays blitz games against an engine, with vim keys', 'Ships a setup script for macOS, Linux, and Nix'],
    technologies: ['JavaScript', 'React', 'Ink', 'tmux'],
    links: [
      { label: 'Source', url: 'https://github.com/Aureliusf/prompt-chess' },
      { label: 'Write-up', url: '/posts/prompt-chess' },
    ],
    visibility: 'public',
  },
  {
    name: 'Markdown2Paper',
    description:
      'An Obsidian plugin that turns a Markdown note into a PDF paper in APA or MLA format, with citations and LaTeX math.',
    evidence: ['The first working version took three hours', 'LaTeX math, images, and MLA format came in a second pass'],
    technologies: ['TypeScript', 'Obsidian', 'jsPDF', 'MathJax'],
    links: [
      { label: 'Source', url: 'https://github.com/Aureliusf/Markdown2Paper' },
      { label: 'Write-up', url: '/posts/markdown2paper' },
    ],
    visibility: 'public',
  },
  {
    name: 'nixOS-n8n',
    description:
      'The NixOS setup I used to open n8n to people outside my network, through an SSH tunnel, while the rest of my homelab stayed private.',
    evidence: ['Runs n8n in Docker on NixOS', 'Traffic enters through nginx on a small public server'],
    technologies: ['NixOS', 'Docker', 'nginx', 'fail2ban'],
    links: [
      { label: 'Source', url: 'https://github.com/Aureliusf/nixOS-n8n' },
      { label: 'Write-up', url: '/posts/nixos' },
    ],
    visibility: 'public',
  },
];

export const profile = {
  name: 'Aurelio Florez',
  siteUrl: 'https://aurelioflorez.com',
  headline:
    'Software engineer who builds infrastructure, tools, and evals for AI agents.',
  summary:
    'Aurelio Florez is a software engineer in Miami who builds the systems around AI agents: a self-hosted LiteLLM gateway for five agents, a read-only MCP server, and evals that check agents against human work. He also builds web apps and developer tools, and debugs the open-source software he runs. He likes agents that do bounded, reversible work.',
  email: 'mail@aurelioflorez.com',
  location: 'Miami, Florida',
  languages: ['English', 'Spanish'],
  availability:
    'Open to AI, backend, infrastructure, and forward-deployed software engineering roles.',
  education: [
    {
      school: 'Florida International University',
      degree: 'BS in Computer Science',
      dates: 'August 2025 to expected May 2027',
      detail: '3.8 GPA',
    },
    {
      school: 'Miami Dade College',
      degree: "Associate's in Computer Science",
      dates: 'August 2021 to December 2024',
    },
  ],
  focus: [
    'AI agent infrastructure, MCP servers, and evaluation systems',
    'Backend engineering and production operations',
    'Infrastructure, security, and recovery',
    'Web apps and developer tools',
    'Workflow automation and ERP integrations',
    'End-to-end ownership and handoff to nontechnical teams',
  ],
  principles: [
    'Bound agent work with scoped permissions, tests, release gates, and human approval.',
    'Tie measured results to the system and time period that produced them.',
    'Treat failed experiments as engineering evidence, not as shipped upstream work.',
  ],
  skills: {
    languages: ['Python', 'TypeScript', 'JavaScript', 'C#', 'Java', 'PHP', 'SQL', 'Bash'],
    aiAndAutomation: [
      'MCP',
      'Agent evaluations',
      'Claude skills',
      'LiteLLM',
      'Langfuse',
      'n8n',
      'Copilot Studio',
    ],
    backendAndData: ['PostgreSQL', 'SQLite', 'Express.js', 'Sage 100', 'REST APIs'],
    infrastructure: [
      'NixOS',
      'Ansible',
      'QEMU/KVM',
      'Libvirt',
      'Docker',
      'GitHub Actions',
      'Cloudflare',
      'Borg',
    ],
    frontend: ['React', 'Astro', 'HTMX', 'Tailwind CSS'],
  },
  proof: [
    'Routes about 110 million tokens per week through a self-hosted LiteLLM gateway for five agents',
    'Restored SSH in 19 seconds and LiteLLM in 36 seconds after host boot in a recovery drill',
    'Built a read-only MCP server with 12 endpoints over 60 approved operations. 130 of 150 evaluation runs matched historical human reports',
    'Diagnosed a headless OAuth bug in Hermes Agent and specified the fix, which another contributor wrote and upstream merged',
    'Migrated more than 150,000 invoices and about 10,000 customer records',
    'Reduced stale-inventory refunds from about 60 per month to one across more than 50 stores',
  ],
  experience,
  projects,
  openSource,
  links: {
    github: 'https://github.com/aureliusf',
    linkedin: 'https://www.linkedin.com/in/aurelioflorez/',
    x: 'https://twitter.com/aurelioflorez',
    resume: '/resume.pdf',
    projects: '/projects',
    writing: '/archives',
    rss: '/rss.xml',
  },
} as const;

export const absoluteUrl = (path: string) => new URL(path, profile.siteUrl).toString();

/** Every kind of project as plain sentences, for the machine-readable files. */
export const evidenceOf = ({ evidence, notes = [] }: AgentProject) =>
  evidence ?? notes.map(({ term, text }) => `${term}: ${text}`);
