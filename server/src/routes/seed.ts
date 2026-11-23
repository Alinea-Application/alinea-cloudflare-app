import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, and } from "drizzle-orm";

// --- Deterministic Mulberry32 PRNG ---

export class Mulberry32 {
  private state: number;

  constructor(seed: number = 42) {
    this.state = seed >>> 0;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  sample<T>(items: readonly T[], count: number): T[] {
    const copy = [...items];
    const result: T[] = [];
    const n = Math.min(count, copy.length);
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(this.next() * copy.length);
      result.push(copy.splice(idx, 1)[0]);
    }
    return result;
  }
}

// --- Vocabularies & Domain Knowledge ---

const FIRST_NAMES = [
  "Sarah", "Alex", "Elena", "Marcus", "Priyah", "David", "Zoe", "Carlos",
  "Liam", "Maya", "Kenji", "Amara", "Tariq", "Chloe", "Julian", "Fatima"
] as const;

const LAST_NAMES = [
  "Chen", "Mercer", "Rostova", "Vance", "Patel", "Kim", "Taylor", "Mendez",
  "Lindqvist", "O'Connor", "Takahashi", "Ndiaye", "Al-Mansoor", "Dubois", "Moretti", "Gomez"
] as const;

const JOB_TITLES = [
  "Staff Product Manager",
  "Principal Edge Architect",
  "Senior UI/UX Designer",
  "Staff Security Engineer",
  "Lead AI Research Engineer",
  "Senior Full-Stack Engineer",
  "Engineering Manager",
  "DevOps & SRE Lead"
] as const;

const COMPANY_NAMES = [
  "HyperScale Edge Labs",
  "Alinea Cloud Systems",
  "OmniVector Networks",
  "Cybernetic Cloud Platforms",
  "ZeroLatency Technologies",
  "VectorStack Systems"
] as const;

const TECH_ADJECTIVES = [
  "Real-Time", "Decentralized", "Fault-Tolerant", "Sub-Millisecond", "Zero-Latency",
  "High-Throughput", "Distributed", "Tamper-Proof", "Autonomous", "Edge-Native"
] as const;

const TECH_NOUNS = [
  "CRDT State Sync", "Vector Embedding Search", "Audit Log Pipeline", "D1 Transaction Engine",
  "Durable Object Mesh", "Role-Based Access Control", "Continuous Triage Flow", "Multi-Org Sharding"
] as const;

const DOMAINS = [
  "Enterprise Engineering Teams", "Global Edge Infrastructure", "SOC2 Compliance Audits",
  "Autonomous Product Operations", "Real-Time Collaboration"
] as const;

const VERBS = [
  "Synchronize", "Orchestrate", "Shard", "Index", "Replicate",
  "Sandbox", "Benchmark", "Encrypt", "Synthesize", "Streamline"
] as const;

const SYSTEM_COMPONENTS = [
  "CRDT Yjs state graph", "Cloudflare D1 SQLite transaction engine",
  "Durable Objects WebSocket coordinator", "Workers AI embeddings pipeline",
  "Audit trail snapshot ledger", "Kanban mutation queue", "Better Auth session verifier"
] as const;

const TECH_STACK = [
  "Cloudflare Workers", "Drizzle ORM", "partyserver", "y-partyserver",
  "Tailwind CSS v4", "Valibot", "Cyber Slate tokens"
] as const;

const LOREM_WORDS = [
  "edge", "sync", "latency", "triage", "feature", "drizzle", "sqlite", "crdt",
  "durable", "object", "pipeline", "schema", "cluster", "token", "vector",
  "milestone", "release", "sprint", "audit", "traceability", "backlog", "matrix",
  "compliance", "encryption", "payload", "replica", "consensus", "throughput", "isolation"
] as const;

// --- Built-in Deterministic FakerGenerator ---

export class FakerGenerator {
  public rng: Mulberry32;

  constructor(seed: number = 42) {
    this.rng = new Mulberry32(seed);
  }

  seed(val: number) {
    this.rng = new Mulberry32(val);
  }

  person = {
    firstName: () => this.rng.pick(FIRST_NAMES),
    lastName: () => this.rng.pick(LAST_NAMES),
    fullName: () => `${this.rng.pick(FIRST_NAMES)} ${this.rng.pick(LAST_NAMES)}`,
    jobTitle: () => this.rng.pick(JOB_TITLES),
    avatar: (seedName?: string) =>
      `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(seedName || this.person.fullName())}`,
  };

  internet = {
    email: (name?: string) => {
      const clean = (name || this.person.fullName()).toLowerCase().replace(/[^a-z0-9]/g, ".");
      return `${clean}@alinea.internal`;
    },
    url: () => `https://${this.rng.pick(["alinea.pt", "docs.alinea.pt"])}/${this.rng.pick(["roadmap", "traceability", "features"])}`,
  };

  company = {
    name: () => this.rng.pick(COMPANY_NAMES),
    catchPhrase: () => `${this.rng.pick(TECH_ADJECTIVES)} ${this.rng.pick(TECH_NOUNS)} for ${this.rng.pick(DOMAINS)}`,
  };

  hacker = {
    phrase: () => `${this.rng.pick(VERBS)} the ${this.rng.pick(TECH_ADJECTIVES)} ${this.rng.pick(SYSTEM_COMPONENTS)} via ${this.rng.pick(TECH_STACK)}`,
  };

  lorem = {
    words: (count = 5) => Array.from({ length: count }, () => this.rng.pick(LOREM_WORDS)).join(" "),
    sentence: () => {
      const words: string[] = Array.from({ length: this.rng.nextInt(6, 12) }, () => this.rng.pick(LOREM_WORDS));
      words[0] = words[0].charAt(0).toUpperCase() + words[0].slice(1);
      return words.join(" ") + ".";
    },
    paragraph: (count = 2) => Array.from({ length: count }, () => this.lorem.sentence()).join(" "),
  };
}

// --- Curated Domain Features Blueprints ---

interface FeatureBlueprint {
  title: string;
  category: "UI/UX" | "Integration" | "Reporting" | "Security" | "Performance" | "Mobile";
  priority: "Critical" | "High" | "Medium" | "Low";
  status: "triage" | "Under Review" | "Planned" | "In Progress" | "In Review" | "Released";
  impact: number;
  effort: number;
  votes: number;
  userStory: string;
  acceptanceCriteria: string;
  aiPriorityReason: string;
  tags: string;
}

const FEATURE_BLUEPRINTS: FeatureBlueprint[] = [
  {
    title: "Edge-First CRDT Concurrent Document Triage",
    category: "Performance",
    priority: "Critical",
    status: "In Progress",
    impact: 5,
    effort: 4,
    votes: 82,
    userStory: "As a Product Lead, I want multi-user real-time state synchronization over Cloudflare Durable Objects so our distributed team can triage features simultaneously without collisions.",
    acceptanceCriteria: "- [x] Implement Yjs CRDT provider over y-partyserver Durable Objects\n- [x] Guarantee state persistence in D1 SQLite on room disconnect\n- [ ] Ensure p95 synchronization roundtrip latency under 45ms across edge regions\n- [ ] Handle seamless offline reconnection and client state re-merging",
    aiPriorityReason: "Critical technical differentiator. Highest customer vote weight (82 votes) and foundational for multi-user collaboration.",
    tags: "crdt, durable-objects, edge, realtime, performance"
  },
  {
    title: "Cyber Slate WCAG 2.2 AAA Contrast Theme System",
    category: "UI/UX",
    priority: "High",
    status: "Released",
    impact: 4,
    effort: 2,
    votes: 64,
    userStory: "As an Accessibility Auditor, I want strict 7:1 contrast ratios on Cyber Slate surface tokens so all engineer and PM personas can navigate triage boards effortlessly in low-light environments.",
    acceptanceCriteria: "- [x] Replace hardcoded Tailwind shades with semantic tokens (bg-surface, text-foreground)\n- [x] Validate automated axe-core accessibility checks at 100% compliance\n- [x] Calibrate primary cyan accent against dark background for AAA compliance\n- [x] Support dynamic system contrast media query override",
    aiPriorityReason: "Mandatory enterprise compliance item. High impact on developer ergonomics with low implementation risk.",
    tags: "design-tokens, wcag-aaa, accessibility, cyber-slate, ui"
  },
  {
    title: "Sofia AI Semantic Feature Deduplication",
    category: "Integration",
    priority: "High",
    status: "In Review",
    impact: 5,
    effort: 3,
    votes: 75,
    userStory: "As a Product Manager, I want Sofia AI to compute vector cosine similarities over incoming requests so duplicate features are merged before backlog grooming.",
    acceptanceCriteria: "- [x] Generate text-embeddings vectors using Cloudflare Workers AI\n- [x] Flag candidate duplicates when semantic cosine similarity exceeds 0.85\n- [ ] Provide one-click merge button preserving vote counts and requester threads\n- [ ] Emit audit log entry detailing AI merge justification",
    aiPriorityReason: "Automates repetitive PM triage toil. Conserves 6+ hours weekly for product team.",
    tags: "ai, sofia, embeddings, deduplication, triage"
  },
  {
    title: "SOC2 Type II Immutable Audit Log Ledger",
    category: "Security",
    priority: "Critical",
    status: "Planned",
    impact: 5,
    effort: 4,
    votes: 58,
    userStory: "As a Chief Information Security Officer, I want every entity mutation to append an immutable version row so our enterprise tenant satisfies SOC2 Type II compliance.",
    acceptanceCriteria: "- [x] Enforce append-only task_versions table with complete JSON snapshot\n- [x] Record timestamp, userId, and changeSummary for every mutation\n- [ ] Prevent hard deletes on workspace project entities\n- [ ] Support cryptographically signed CSV/JSON export for compliance auditors",
    aiPriorityReason: "Mandatory procurement gate for enterprise contracts. Zero tolerance for missing audit history.",
    tags: "security, audit, soc2, compliance, enterprise"
  },
  {
    title: "Multi-Tenant Cloudflare D1 Namespace Sharding",
    category: "Performance",
    priority: "Critical",
    status: "In Progress",
    impact: 5,
    effort: 5,
    votes: 71,
    userStory: "As a Systems Architect, I want all Drizzle queries strictly scoped by projectId so tenant data remains physically and logically isolated at edge scale.",
    acceptanceCriteria: "- [x] Add projectId foreign keys to all workspace relational tables\n- [x] Enforce eq(table.projectId, projectId) in all select/update/delete operations\n- [ ] Validate cross-tenant query leak prevention in empirical integration test suite\n- [ ] Benchmark query throughput under 100 concurrent simulated tenants",
    aiPriorityReason: "P0 Architectural Invariant. Strict tenant isolation ensures zero cross-workspace data bleed.",
    tags: "d1, multi-tenancy, drizzle, security, database"
  },
  {
    title: "Real-Time WebSocket Reconnect with Exponential Backoff",
    category: "Performance",
    priority: "Medium",
    status: "Planned",
    impact: 3,
    effort: 2,
    votes: 39,
    userStory: "As a Mobile Engineer, I want the client websocket link to automatically reconnect with randomized jitter so network handoffs never desynchronize the board.",
    acceptanceCriteria: "- [x] Implement Full-Jitter exponential backoff algorithm (min: 250ms, max: 8000ms)\n- [ ] Queue local mutations during offline disconnection\n- [ ] Re-send unacknowledged frames sequentially on reconnect\n- [ ] Display unobtrusive connection health pill indicator in navigation bar",
    aiPriorityReason: "Improves client resilience on spotty Wi-Fi networks and mobile hotspots.",
    tags: "websocket, realtime, networking, resiliency"
  },
  {
    title: "Interactive Dependency DAG Graph Visualization",
    category: "UI/UX",
    priority: "High",
    status: "Under Review",
    impact: 4,
    effort: 3,
    votes: 49,
    userStory: "As an Engineering Manager, I want a visual directed acyclic graph of task dependencies so I can identify release blockers and critical path items instantly.",
    acceptanceCriteria: "- [x] Store directed pairs in task_dependencies table with 'blocks' and 'relates_to' types\n- [x] Prevent cyclical graph insertions using Tarjan/DFS cycle detection\n- [ ] Render interactive SVG/Canvas node graph with zoom and pan controls\n- [ ] Highlight active critical paths in glowing emerald accent",
    aiPriorityReason: "High visual impact for cross-functional sprint planning and roadmap stakeholder presentations.",
    tags: "roadmap, dependencies, dag, visualization, ui"
  },
  {
    title: "Traceability Matrix with Bi-directional Audit Trails",
    category: "Reporting",
    priority: "High",
    status: "In Review",
    impact: 4,
    effort: 3,
    votes: 52,
    userStory: "As a QA Director, I want a bi-directional traceability matrix linking customer requests, sprint tasks, and git commits so test coverage is 100% accountable.",
    acceptanceCriteria: "- [x] Create traceability router linking tasks to releases and milestones\n- [ ] Display upstream requirements and downstream verification test links\n- [ ] Export matrix report to PDF and Markdown format for compliance reviews\n- [ ] Flag orphaned features lacking sprint assignments",
    aiPriorityReason: "Empowers QA and PM leaders to track requirements from conception to edge release.",
    tags: "traceability, qa, audit, reporting, compliance"
  },
  {
    title: "Automated RICE Scoring Triage Flow",
    category: "Integration",
    priority: "Medium",
    status: "Planned",
    impact: 4,
    effort: 2,
    votes: 44,
    userStory: "As a Product Operations Lead, I want RICE (Reach, Impact, Confidence, Effort) calculated automatically on feature submission so triage rankings are quantitative.",
    acceptanceCriteria: "- [x] Compute priority score: (Reach * Impact * Confidence) / Effort\n- [x] Sort triage column by normalized priority vector\n- [ ] Allow customizable formula weighting presets per workspace\n- [ ] Update priority rank dynamically on customer upvotes",
    aiPriorityReason: "Replaces subjective opinions with quantifiable product prioritization metrics.",
    tags: "triage, rice-score, prioritization, analytics"
  },
  {
    title: "Threaded Comments with User @Mentions",
    category: "UI/UX",
    priority: "Medium",
    status: "In Progress",
    impact: 3,
    effort: 2,
    votes: 38,
    userStory: "As a Feature Collaborator, I want to reply directly to discussion points and @mention teammates so context is preserved in nested threads.",
    acceptanceCriteria: "- [x] Support parentId self-referencing relationship in task_comments\n- [x] Parse @mentions username syntax into JSON user ID arrays\n- [ ] Send instant browser and email notifications to tagged teammates\n- [ ] Support rich markdown formatting in comment bodies",
    aiPriorityReason: "Core collaboration feature needed to prevent context fragmentation across Slack and Jira.",
    tags: "collaboration, comments, mentions, ui"
  },
  {
    title: "Stripe Metered Billing Integration for Enterprise Workspaces",
    category: "Integration",
    priority: "High",
    status: "Under Review",
    impact: 4,
    effort: 3,
    votes: 46,
    userStory: "As a Finance Administrator, I want workspace billing tiers automatically enforced based on member count and AI triage usage so our organization stays compliant.",
    acceptanceCriteria: "- [x] Enforce free/pro/enterprise tier limits on daily AI story generation\n- [x] Implement Stripe webhook handlers for subscription lifecycle updates\n- [ ] Provide billing usage breakdown chart in workspace settings\n- [ ] Generate downloadable monthly tax invoices via Stripe Customer Portal",
    aiPriorityReason: "Direct monetization driver and critical for SaaS tier governance.",
    tags: "billing, stripe, enterprise, subscriptions"
  },
  {
    title: "Sub-50ms Vector Embedding Search over Cloudflare AI",
    category: "Performance",
    priority: "High",
    status: "In Progress",
    impact: 5,
    effort: 4,
    votes: 68,
    userStory: "As a Search User, I want natural language queries to search features by semantic meaning rather than exact keywords so I can discover related customer problems.",
    acceptanceCriteria: "- [x] Run hybrid lexical + semantic search pipeline in features router\n- [x] Pre-filter candidates by status, category, and vote thresholds before vector ranking\n- [ ] Cache frequent embedding vectors in Cloudflare Workers KV\n- [ ] Return cosine similarity score alongside highlighted match snippets",
    aiPriorityReason: "Dramatically improves discoverability across backlogs exceeding 100+ features.",
    tags: "ai, search, embeddings, cloudflare-workers, performance"
  },
  {
    title: "Kanban Swimlane Partitioning by Work Squad",
    category: "UI/UX",
    priority: "Medium",
    status: "Planned",
    impact: 3,
    effort: 2,
    votes: 33,
    userStory: "As an Engineering Manager, I want to toggle horizontal swimlanes by Work Team on the board so I can inspect squad velocity and balance workloads.",
    acceptanceCriteria: "- [x] Group task cards by task_team_assignees associations\n- [ ] Add collapsible squad swimlane headers with card count chips\n- [ ] Support cross-squad drag-and-drop reassignment\n- [ ] Persist selected swimlane view preference in user settings",
    aiPriorityReason: "Eliminates board clutter for multi-team engineering organizations.",
    tags: "kanban, swimlanes, squads, teams, ui"
  },
  {
    title: "Tamper-Proof Feature Snapshot Rollback Mechanism",
    category: "Security",
    priority: "High",
    status: "triage",
    impact: 4,
    effort: 3,
    votes: 41,
    userStory: "As a Workspace Admin, I want to roll back a feature to any historical snapshot version with an explicit audit note so unintended edits are remediated safely.",
    acceptanceCriteria: "- [x] Query task_versions history ordered by version_number descending\n- [x] Restore task columns from selected JSON snapshot payload\n- [ ] Emit new version record describing rollback origin version\n- [ ] Restrict rollback capabilities to admin and owner roles",
    aiPriorityReason: "Provides safe undo and disaster recovery for high-value feature tickets.",
    tags: "audit, rollback, security, versioning"
  },
  {
    title: "Real-Time Collaborative Multi-Cursor Presence",
    category: "UI/UX",
    priority: "Low",
    status: "Planned",
    impact: 3,
    effort: 3,
    votes: 27,
    userStory: "As a Product Designer, I want to see colored cursor bubbles of active teammates on the roadmap board so our live review meetings feel synchronized.",
    acceptanceCriteria: "- [x] Transmit ephemeral cursor coordinates via Yjs Awareness protocol\n- [ ] Render teammate name tag and avatar badge adjacent to pointer\n- [ ] Fade out inactive cursors after 5 seconds of inactivity\n- [ ] Add privacy toggle to mask personal cursor position",
    aiPriorityReason: "Delightful multiplayer UI touch that elevates collaborative team demos.",
    tags: "presence, cursors, yjs, realtime, ui"
  },
  {
    title: "Automated Sprint Burndown and Velocity Analytics",
    category: "Reporting",
    priority: "Medium",
    status: "Under Review",
    impact: 3,
    effort: 2,
    votes: 35,
    userStory: "As a Scrum Master, I want automated sprint burndown curves calculated from story points and effort scores so our delivery commitments stay predictable.",
    acceptanceCriteria: "- [x] Aggregate daily completed effort points across sprint date ranges\n- [ ] Generate ideal burn rate line versus actual completion trajectory\n- [ ] Compute historical team velocity rolling averages\n- [ ] Export sprint summary graphics to team Slack channel",
    aiPriorityReason: "Standard agile delivery requirement for engineering leadership reviews.",
    tags: "analytics, burndown, sprints, reporting, agile"
  },
  {
    title: "Role-Based Access Control with Scoped API Keys",
    category: "Security",
    priority: "High",
    status: "In Progress",
    impact: 4,
    effort: 3,
    votes: 56,
    userStory: "As a DevOps Lead, I want CI/CD bots to access the features API using scoped read/write API tokens so automated scripts don't require user session cookies.",
    acceptanceCriteria: "- [x] Support Bearer token header authorization alongside Better Auth cookies\n- [x] Restrict token scopes to specific workspace projects\n- [ ] Log token usage with IP and user agent in audit history\n- [ ] Support one-click API key revocation in workspace settings",
    aiPriorityReason: "Essential for headless CI/CD pipeline automation and GitHub Actions triage triggers.",
    tags: "auth, api-keys, rbac, security, devops"
  },
  {
    title: "Markdown PRD Export to Confluence & Notion",
    category: "Integration",
    priority: "Medium",
    status: "triage",
    impact: 3,
    effort: 2,
    votes: 31,
    userStory: "As a Technical Writer, I want to export full feature specs including user stories and acceptance criteria as clean Markdown so documentation stays in sync.",
    acceptanceCriteria: "- [x] Assemble feature title, user story, acceptance checklist, and metadata into Markdown\n- [ ] Add Copy Markdown to Clipboard button in feature drawer\n- [ ] Support one-click webhook sync to Confluence Cloud REST API\n- [ ] Include permalink back to live Alinea feature ticket",
    aiPriorityReason: "Bridges the gap between Alinea triage and external enterprise wiki knowledgebases.",
    tags: "confluence, markdown, documentation, export"
  },
  {
    title: "Smart Acceptance Criteria Synthesis from Triage Tickets",
    category: "Integration",
    priority: "High",
    status: "In Review",
    impact: 4,
    effort: 3,
    votes: 61,
    userStory: "As a Product Manager, I want Sofia AI to analyze unstructured customer feedback and generate structured Gherkin/checklist acceptance criteria automatically.",
    acceptanceCriteria: "- [x] Extract technical testable assertions from problem descriptions\n- [x] Format output strictly as markdown checkboxes (- [ ] Assert condition)\n- [ ] Prevent AI hallucinations via grounded few-shot prompt engineering\n- [ ] Allow manual editing and re-prompting with custom engineer hints",
    aiPriorityReason: "Cuts feature definition turnaround time from hours to seconds for PMs.",
    tags: "ai, sofia, prompt-engineering, acceptance-criteria"
  },
  {
    title: "Offline-First Optimistic UI Updates via IndexedDB",
    category: "Performance",
    priority: "Medium",
    status: "Under Review",
    impact: 4,
    effort: 3,
    votes: 42,
    userStory: "As a Remote Engineer, I want drag-and-drop column status changes to apply immediately with zero UI delay even when network packets are slow.",
    acceptanceCriteria: "- [x] Apply optimistic UI state updates in TanStack Query cache\n- [ ] Buffer pending mutations in local IndexedDB store\n- [ ] Roll back card position cleanly if edge server returns 4xx/5xx\n- [ ] Display unobtrusive offline synchronization indicator",
    aiPriorityReason: "Guarantees butter-smooth 60fps UX regardless of edge transit latency.",
    tags: "offline-first, optimistic-ui, indexeddb, tanstack-query"
  },
  {
    title: "Edge Rate-Limiter and DDoS Protection Shield",
    category: "Security",
    priority: "High",
    status: "Planned",
    impact: 4,
    effort: 2,
    votes: 48,
    userStory: "As an SRE, I want abusive API requests throttled at Cloudflare edge worker boundaries so malicious scrapers cannot degrade database performance.",
    acceptanceCriteria: "- [x] Enforce IP-based sliding window rate limits (120 req/min per tenant)\n- [ ] Return standard 429 Too Many Requests with Retry-After header\n- [ ] Whitelist authenticated enterprise webhook sources\n- [ ] Export anomaly metrics to Cloudflare Analytics dashboard",
    aiPriorityReason: "Protects D1 database compute quotas from runaway automated scripts.",
    tags: "rate-limiting, ddos, cloudflare, security, sre"
  },
  {
    title: "Mobile Responsive Touch-Optimized Triage Cards",
    category: "Mobile",
    priority: "Low",
    status: "Released",
    impact: 3,
    effort: 2,
    votes: 29,
    userStory: "As an Executive on the Go, I want swipe gestures to quickly approve or snooze triage cards on mobile screens so I can clear my backlog during transit.",
    acceptanceCriteria: "- [x] Implement touch gesture listeners with responsive CSS snap points\n- [x] Swipe right to promote ticket to Planned column\n- [x] Swipe left to defer or archive ticket\n- [x] Ensure minimum touch target size of 44x44px for accessibility",
    aiPriorityReason: "Increases mobile executive engagement during asynchronous triage reviews.",
    tags: "mobile, responsive, gestures, touch, ui"
  },
  {
    title: "Automated Release Notes Generator from Merged Features",
    category: "Reporting",
    priority: "Medium",
    status: "Planned",
    impact: 3,
    effort: 2,
    votes: 37,
    userStory: "As a Product Marketing Lead, I want completed features in a version release synthesized into customer-facing release notes with category headings.",
    acceptanceCriteria: "- [x] Query all features assigned to releaseId with status 'Released'\n- [ ] Group bullet points under Features, Enhancements, and Bug Fixes\n- [ ] Generate changelog markdown snippet ready for marketing blast\n- [ ] Include contributor attributions for team member assignees",
    aiPriorityReason: "Eliminates manual changelog compilation before every production release.",
    tags: "releases, changelog, reporting, automation"
  },
  {
    title: "Figma Design Token Two-Way Sync Plugin",
    category: "Integration",
    priority: "Low",
    status: "triage",
    impact: 3,
    effort: 3,
    votes: 24,
    userStory: "As a UI Designer, I want color and spacing token updates in Figma to open pull requests updating Cyber Slate tokens in the repository.",
    acceptanceCriteria: "- [x] Define standardized JSON schema for Cyber Slate theme variables\n- [ ] Authenticate Figma REST API with webhook event triggers\n- [ ] Transform design token variables into Tailwind v4 @theme directives\n- [ ] Post visual diff screenshot to engineering review channel",
    aiPriorityReason: "Bridges the gap between design system files and production CSS tokens.",
    tags: "figma, design-tokens, integration, styling"
  },
  {
    title: "SAML 2.0 & OIDC Enterprise Single Sign-On",
    category: "Security",
    priority: "Critical",
    status: "Planned",
    impact: 5,
    effort: 4,
    votes: 67,
    userStory: "As an Enterprise IT Director, I want employees to authenticate using Okta or Microsoft Entra ID so our corporate access policies are centrally enforced.",
    acceptanceCriteria: "- [x] Configure Better Auth generic OAuth / OIDC provider adapter\n- [ ] Map enterprise SAML assertion attributes to user role and squad memberships\n- [ ] Support just-in-time (JIT) user provisioning on first login\n- [ ] Enforce mandatory MFA for enterprise tenant domains",
    aiPriorityReason: "Hard requirement for enterprise IT approvals and multi-thousand seat contracts.",
    tags: "sso, saml, okta, oidc, security, enterprise"
  }
];

// --- Seed Router Definition ---

export const seedRouter = new Hono<{
  Bindings: {
    DB: D1Database;
    ENVIRONMENT?: string;
  };
}>();

// Dev/Test Environment Guard Middleware
seedRouter.use("*", async (c, next) => {
  const env = (c.env as any)?.ENVIRONMENT;
  const isCloudflareEdge = Boolean(c.req.header("cf-ray"));
  const configuredSecret = (c.env as any)?.SEED_BYPASS_SECRET;
  const bypassSecret = c.req.header("x-seed-bypass");
  const hasValidBypass =
    typeof configuredSecret === "string" &&
    configuredSecret.length > 0 &&
    bypassSecret === configuredSecret;

  // Block seeding on Cloudflare Edge (production) or when ENVIRONMENT=production unless a configured secret matches
  if ((env === "production" || isCloudflareEdge) && !hasValidBypass) {
    return c.json({ error: "Database seeding is disabled in production" }, 403);
  }

  await next();
});

// Shared Realistic Seeding Handler
async function handleSeedRealistic(c: any) {
  const db = drizzle(c.env.DB, { schema });

  let body: { projectId?: string; featureCount?: number; seed?: number } = {};
  try {
    body = await c.req.json();
  } catch {
    // Optional body; fallback to defaults
  }

  const rngSeed = typeof body.seed === "number" ? body.seed : 42;
  const rawCount = typeof body.featureCount === "number" ? body.featureCount : 35;
  const targetFeatureCount = Math.max(10, Math.min(150, rawCount));

  const faker = new FakerGenerator(rngSeed);

  // --- 1. Project Management ---
  let projectId = body.projectId;
  let projectSlug = "";

  if (projectId) {
    const existingProject = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .get();

    if (existingProject) {
      projectSlug = existingProject.slug;
    } else {
      projectSlug = `proj-${projectId.slice(0, 8)}`;
      await db.insert(schema.projects).values({
        id: projectId,
        name: "Enterprise Workspace",
        slug: projectSlug,
        tier: "enterprise",
        createdAt: new Date(),
      });
    }
  } else {
    projectId = crypto.randomUUID();
    const company = faker.company.name();
    const slugSuffix = faker.rng.nextInt(1000, 9999);
    projectSlug = `${company.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${slugSuffix}`;

    await db.insert(schema.projects).values({
      id: projectId,
      name: `${company} Workspace`,
      slug: projectSlug,
      tier: "enterprise",
      createdAt: new Date(),
    });
  }

  // --- 2. Users & Project Members (8 Realistic Users) ---
  const seedUsersConfig = [
    { name: "Sarah Chen", email: "sarah.chen@alinea.internal", role: "admin", projectRole: "owner", title: "Staff Product Manager" },
    { name: "Alex Mercer", email: "alex.mercer@alinea.internal", role: "admin", projectRole: "admin", title: "Principal Edge Architect" },
    { name: "Elena Rostova", email: "elena.rostova@alinea.internal", role: "member", projectRole: "member", title: "Senior UI/UX Designer" },
    { name: "Marcus Vance", email: "marcus.vance@alinea.internal", role: "admin", projectRole: "admin", title: "Staff Security Engineer" },
    { name: "Priyah Patel", email: "priyah.patel@alinea.internal", role: "member", projectRole: "member", title: "Lead AI Research Engineer" },
    { name: "David Kim", email: "david.kim@alinea.internal", role: "member", projectRole: "member", title: "Senior Full-Stack Engineer" },
    { name: "Zoe Taylor", email: "zoe.taylor@alinea.internal", role: "admin", projectRole: "admin", title: "Engineering Manager" },
    { name: "Carlos Mendez", email: "carlos.mendez@alinea.internal", role: "member", projectRole: "member", title: "DevOps & SRE Lead" },
  ];

  const seededUsers: Array<{ id: string; name: string; email: string; projectRole: string }> = [];

  for (const u of seedUsersConfig) {
    const existing = await db.select().from(schema.user).where(eq(schema.user.email, u.email)).get();
    let uid = existing?.id;
    if (!uid) {
      uid = crypto.randomUUID();
      await db.insert(schema.user).values({
        id: uid,
        name: u.name,
        email: u.email,
        emailVerified: true,
        image: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(u.name.replace(/\s+/g, ""))}`,
        role: u.role,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    // Ensure project membership
    const member = await db
      .select()
      .from(schema.projectMembers)
      .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, uid)))
      .get();

    if (!member) {
      await db.insert(schema.projectMembers).values({
        id: crypto.randomUUID(),
        projectId,
        userId: uid,
        role: u.projectRole,
        createdAt: new Date(),
      });
    }

    seededUsers.push({ id: uid, name: u.name, email: u.email, projectRole: u.projectRole });
  }

  // --- 3. Board & Canonical Columns (4 Columns) ---
  let board = await db.select().from(schema.boards).where(eq(schema.boards.projectId, projectId)).get();
  let boardId: string;
  if (!board) {
    boardId = crypto.randomUUID();
    await db.insert(schema.boards).values({
      id: boardId,
      projectId,
      name: "Product Delivery Board",
      createdAt: new Date(),
    });
  } else {
    boardId = board.id;
  }

  const canonicalColumns = [
    { name: "Planned", order: 0, color: "text-foreground bg-surface border-border" },
    { name: "In Progress", order: 1, color: "text-primary bg-primary/10 border-primary/20" },
    { name: "In Review", order: 2, color: "text-purple-600 bg-purple-500/10 border-purple-500/20" },
    { name: "Done", order: 3, color: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20" },
  ];

  const columnMap: Record<string, string> = {};
  for (const col of canonicalColumns) {
    const existingCol = await db
      .select()
      .from(schema.columns)
      .where(and(eq(schema.columns.boardId, boardId), eq(schema.columns.name, col.name)))
      .get();

    if (existingCol) {
      columnMap[col.name] = existingCol.id;
    } else {
      const colId = crypto.randomUUID();
      await db.insert(schema.columns).values({
        id: colId,
        boardId,
        name: col.name,
        order: col.order,
        color: col.color,
      });
      columnMap[col.name] = colId;
    }
  }

  // --- 4. Work Teams & Squad Members (4 Named Teams) ---
  const teamConfigs = [
    {
      name: "Core Platform Squad",
      description: "Distributed services, CRDT sync engine, and D1 database migrations",
      color: "text-blue-500 bg-blue-500/10 border-blue-500/30",
      memberIndices: [0, 1, 5, 7], // Sarah, Alex, David, Carlos
    },
    {
      name: "Mobile & Edge Squad",
      description: "Cloudflare Workers edge delivery, client UI, and offline-first caching",
      color: "text-cyan-500 bg-cyan-500/10 border-cyan-500/30",
      memberIndices: [1, 2, 5], // Alex, Elena, David
    },
    {
      name: "AI & Data Intelligence",
      description: "Sofia AI triage copilot, embeddings search, and LLM prioritization",
      color: "text-purple-500 bg-purple-500/10 border-purple-500/30",
      memberIndices: [0, 4, 5], // Sarah, Priyah, David
    },
    {
      name: "Security & Compliance",
      description: "Multi-tenant isolation, RBAC permissions, audit logging, and SOC2 readiness",
      color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/30",
      memberIndices: [3, 6, 7], // Marcus, Zoe, Carlos
    },
  ];

  const seededTeams: Array<{ id: string; name: string }> = [];

  for (const tc of teamConfigs) {
    const existingTeam = await db
      .select()
      .from(schema.workTeams)
      .where(and(eq(schema.workTeams.projectId, projectId), eq(schema.workTeams.name, tc.name)))
      .get();

    let teamId = existingTeam?.id;
    if (!teamId) {
      teamId = crypto.randomUUID();
      await db.insert(schema.workTeams).values({
        id: teamId,
        projectId,
        name: tc.name,
        description: tc.description,
        color: tc.color,
        createdAt: new Date(),
      });
    }

    // Populate team members
    for (const memberIdx of tc.memberIndices) {
      const u = seededUsers[memberIdx];
      if (!u) continue;
      const existingLink = await db
        .select()
        .from(schema.workTeamMembers)
        .where(and(eq(schema.workTeamMembers.teamId, teamId), eq(schema.workTeamMembers.userId, u.id)))
        .get();

      if (!existingLink) {
        await db.insert(schema.workTeamMembers).values({
          id: crypto.randomUUID(),
          projectId,
          teamId,
          userId: u.id,
          createdAt: new Date(),
        });
      }
    }

    seededTeams.push({ id: teamId, name: tc.name });
  }

  // --- 5. Products & Versioned Releases (3 Products, 6 Releases) ---
  const productConfigs = [
    { key: "CORE", name: "Alinea Core Platform", description: "Edge-first collaborative triage and Kanban workspace" },
    { key: "EDGE", name: "Cloudflare Edge Sync", description: "Real-time CRDT synchronization over Workers & Durable Objects" },
    { key: "INSIGHT", name: "AI Triage Copilot", description: "Sofia autonomous backlog prioritization and PRD synthesis" },
  ];

  const seededProducts: Array<{ id: string; key: string; name: string }> = [];

  for (const pc of productConfigs) {
    const existingProd = await db
      .select()
      .from(schema.products)
      .where(and(eq(schema.products.projectId, projectId), eq(schema.products.key, pc.key)))
      .get();

    let prodId = existingProd?.id;
    if (!prodId) {
      prodId = crypto.randomUUID();
      await db.insert(schema.products).values({
        id: prodId,
        projectId,
        key: pc.key,
        name: pc.name,
        description: pc.description,
        createdAt: new Date(),
      });
    }
    seededProducts.push({ id: prodId, key: pc.key, name: pc.name });
  }

  const releaseConfigs = [
    { productIdx: 0, version: "v1.0.0", name: "Foundation GA", status: "released", daysAgo: 60, notes: "Multi-tenant workspaces and Kanban triage" },
    { productIdx: 0, version: "v1.1.0", name: "Traceability & Audit", status: "in_progress", daysAgo: -14, notes: "Deep version history and dependency graphing" },
    { productIdx: 1, version: "v0.9.0", name: "Edge Preview", status: "released", daysAgo: 30, notes: "Durable Objects & Yjs CRDT real-time sync preview" },
    { productIdx: 1, version: "v1.0.0", name: "Edge Global Sync GA", status: "in_progress", daysAgo: -7, notes: "Sub-50ms CRDT sync across edge nodes" },
    { productIdx: 2, version: "v0.5.0-beta", name: "Copilot Alpha", status: "released", daysAgo: 45, notes: "Sofia AI initial user story synthesis" },
    { productIdx: 2, version: "v1.0.0", name: "Autonomous Prioritization", status: "planned", daysAgo: -30, notes: "Automated RICE scoring and semantic deduplication" },
  ];

  const seededReleases: Array<{ id: string; version: string; productId: string }> = [];

  for (const rc of releaseConfigs) {
    const prod = seededProducts[rc.productIdx];
    const existingRel = await db
      .select()
      .from(schema.productReleases)
      .where(and(eq(schema.productReleases.productId, prod.id), eq(schema.productReleases.version, rc.version)))
      .get();

    let relId = existingRel?.id;
    if (!relId) {
      relId = crypto.randomUUID();
      await db.insert(schema.productReleases).values({
        id: relId,
        projectId,
        productId: prod.id,
        version: rc.version,
        name: rc.name,
        status: rc.status,
        releaseDate: new Date(Date.now() - rc.daysAgo * 86400000),
        notes: rc.notes,
        createdAt: new Date(),
      });
    }
    seededReleases.push({ id: relId, version: rc.version, productId: prod.id });
  }

  // --- 6. Milestones & Sprints (4 Milestones, 3 Sprints) ---
  const milestoneConfigs = [
    { title: "Zero-Downtime D1 Edge Replication", status: "achieved", targetDays: -20, desc: "Seamless SQLite edge failover and migration sync", prodIdx: 0 },
    { title: "Sub-50ms CRDT Global Sync", status: "upcoming", targetDays: 15, desc: "Global WebSocket benchmark under 50ms p95 latency", prodIdx: 1 },
    { title: "SOC2 Type II Compliance Readiness", status: "upcoming", targetDays: 40, desc: "Comprehensive audit log trail, tamper-proof version history, and role-based policies", prodIdx: null },
    { title: "LLM Triage Quality Benchmark >90%", status: "at_risk", targetDays: 10, desc: "AI acceptance criteria and prioritization accuracy exceeding human benchmark", prodIdx: 2 },
  ];

  const seededMilestones: Array<{ id: string; title: string }> = [];

  for (const mc of milestoneConfigs) {
    const existingMile = await db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.projectId, projectId), eq(schema.milestones.title, mc.title)))
      .get();

    let mId = existingMile?.id;
    if (!mId) {
      mId = crypto.randomUUID();
      const associatedProdId = mc.prodIdx !== null ? seededProducts[mc.prodIdx]?.id : null;
      await db.insert(schema.milestones).values({
        id: mId,
        projectId,
        productId: associatedProdId,
        title: mc.title,
        description: mc.desc,
        targetDate: new Date(Date.now() + mc.targetDays * 86400000),
        status: mc.status,
        createdAt: new Date(),
      });
    }
    seededMilestones.push({ id: mId, title: mc.title });
  }

  const sprintConfigs = [
    { name: "Sprint 24", startDaysAgo: 28, endDaysAgo: 14 },
    { name: "Sprint 25", startDaysAgo: 14, endDaysAgo: 0 },
    { name: "Sprint 26", startDaysAgo: 0, endDaysAgo: -14 },
  ];

  const seededSprints: Array<{ id: string; name: string }> = [];

  for (const sc of sprintConfigs) {
    const existingSprint = await db
      .select()
      .from(schema.sprints)
      .where(and(eq(schema.sprints.projectId, projectId), eq(schema.sprints.name, sc.name)))
      .get();

    let sId = existingSprint?.id;
    if (!sId) {
      sId = crypto.randomUUID();
      await db.insert(schema.sprints).values({
        id: sId,
        projectId,
        name: sc.name,
        startDate: new Date(Date.now() - sc.startDaysAgo * 86400000),
        endDate: new Date(Date.now() - sc.endDaysAgo * 86400000),
        createdAt: new Date(),
      });
    }
    seededSprints.push({ id: sId, name: sc.name });
  }

  // --- 7. High-Volume Features (tasks) ---
  const seededTasks: Array<{
    id: string;
    title: string;
    description: string;
    status: string;
    category: string;
    priority: string;
    impact: number;
    effort: number;
    votes: number;
    acceptanceCriteria: string;
  }> = [];

  for (let i = 0; i < targetFeatureCount; i++) {
    const bp = FEATURE_BLUEPRINTS[i % FEATURE_BLUEPRINTS.length];
    const product = seededProducts[i % seededProducts.length];
    const prodReleases = seededReleases.filter((r) => r.productId === product.id);
    const release = prodReleases[i % prodReleases.length] || seededReleases[0];
    const milestone = seededMilestones[i % seededMilestones.length];
    const sprint = seededSprints[i % seededSprints.length];
    const requester = seededUsers[i % seededUsers.length];
    const primaryAssignee = seededUsers[(i + 1) % seededUsers.length];

    // Status variation
    const statusCycle: Array<"triage" | "Under Review" | "Planned" | "In Progress" | "In Review" | "Released"> = [
      "Planned", "In Progress", "In Review", "Released", "Under Review", "triage"
    ];
    const status = i < FEATURE_BLUEPRINTS.length ? bp.status : statusCycle[i % statusCycle.length];

    // Determine board column
    let columnId: string | null = null;
    if (status === "Planned") columnId = columnMap["Planned"] || null;
    else if (status === "In Progress") columnId = columnMap["In Progress"] || null;
    else if (status === "In Review") columnId = columnMap["In Review"] || null;
    else if (status === "Released") columnId = columnMap["Done"] || null;
    else columnId = columnMap["Planned"] || null;

    const taskNum = 101 + i;
    const taskId = `${product.key}-${taskNum}`;
    const featureTitle = i < FEATURE_BLUEPRINTS.length ? bp.title : `${bp.title} [Phase ${Math.floor(i / FEATURE_BLUEPRINTS.length) + 1}]`;

    // Check if task already exists
    const existingTask = await db
      .select({ id: schema.tasks.id })
      .from(schema.tasks)
      .where(eq(schema.tasks.id, taskId))
      .get();

    if (!existingTask) {
      await db.insert(schema.tasks).values({
        id: taskId,
        projectId,
        columnId,
        sprintId: sprint.id,
        productId: product.id,
        releaseId: release.id,
        milestoneId: milestone.id,
        title: featureTitle,
        description: bp.userStory,
        taskType: "feature",
        status,
        category: bp.category,
        priority: bp.priority,
        impact: bp.impact,
        effort: bp.effort,
        votes: Math.min(85, Math.max(1, bp.votes + (i % 7) - 3)),
        userStory: bp.userStory,
        acceptanceCriteria: bp.acceptanceCriteria,
        tags: bp.tags,
        requesterId: requester.id,
        assigneeId: primaryAssignee.id,
        aiPriorityReason: bp.aiPriorityReason,
        order: i,
        createdAt: new Date(Date.now() - (targetFeatureCount - i) * 3600000 * 6),
        updatedAt: new Date(),
      });
    }

    seededTasks.push({
      id: taskId,
      title: featureTitle,
      description: bp.userStory,
      status,
      category: bp.category,
      priority: bp.priority,
      impact: bp.impact,
      effort: bp.effort,
      votes: bp.votes,
      acceptanceCriteria: bp.acceptanceCriteria,
    });

    // --- 8. Multi-Assignees (Users & Teams) ---
    // Multi-user assignees (1-3 users per feature)
    const userAssigneeCount = (i % 3) + 1;
    for (let uIdx = 0; uIdx < userAssigneeCount; uIdx++) {
      const assignedUser = seededUsers[(i + uIdx) % seededUsers.length];
      const existingUserAssignee = await db
        .select()
        .from(schema.taskUserAssignees)
        .where(and(eq(schema.taskUserAssignees.taskId, taskId), eq(schema.taskUserAssignees.userId, assignedUser.id)))
        .get();

      if (!existingUserAssignee) {
        await db.insert(schema.taskUserAssignees).values({
          id: crypto.randomUUID(),
          projectId,
          taskId,
          userId: assignedUser.id,
          assignedAt: new Date(),
        });
      }
    }

    // Multi-team assignees (1-2 teams per feature)
    const teamAssigneeCount = (i % 2) + 1;
    for (let tIdx = 0; tIdx < teamAssigneeCount; tIdx++) {
      const assignedTeam = seededTeams[(i + tIdx) % seededTeams.length];
      const existingTeamAssignee = await db
        .select()
        .from(schema.taskTeamAssignees)
        .where(and(eq(schema.taskTeamAssignees.taskId, taskId), eq(schema.taskTeamAssignees.teamId, assignedTeam.id)))
        .get();

      if (!existingTeamAssignee) {
        await db.insert(schema.taskTeamAssignees).values({
          id: crypto.randomUUID(),
          projectId,
          taskId,
          teamId: assignedTeam.id,
          assignedAt: new Date(),
        });
      }
    }
  }

  // --- 9. Dependencies (8 Non-Cyclic DAG Dependencies) ---
  const dependencyPairs = [
    { targetIdx: 1, dependsOnIdx: 0, type: "blocks" },
    { targetIdx: 2, dependsOnIdx: 0, type: "relates_to" },
    { targetIdx: 3, dependsOnIdx: 1, type: "blocks" },
    { targetIdx: 4, dependsOnIdx: 2, type: "relates_to" },
    { targetIdx: 5, dependsOnIdx: 3, type: "blocks" },
    { targetIdx: 6, dependsOnIdx: 4, type: "blocks" },
    { targetIdx: 7, dependsOnIdx: 5, type: "relates_to" },
    { targetIdx: 8, dependsOnIdx: 6, type: "blocks" },
  ];

  let seededDependenciesCount = 0;

  for (const dep of dependencyPairs) {
    if (dep.targetIdx < seededTasks.length && dep.dependsOnIdx < seededTasks.length) {
      const tId = seededTasks[dep.targetIdx].id;
      const dId = seededTasks[dep.dependsOnIdx].id;

      const existingDep = await db
        .select()
        .from(schema.taskDependencies)
        .where(and(eq(schema.taskDependencies.taskId, tId), eq(schema.taskDependencies.dependsOnTaskId, dId)))
        .get();

      if (!existingDep) {
        await db.insert(schema.taskDependencies).values({
          id: crypto.randomUUID(),
          projectId,
          taskId: tId,
          dependsOnTaskId: dId,
          dependencyType: dep.type,
          createdAt: new Date(),
        });
      }
      seededDependenciesCount++;
    }
  }

  // --- 10. Version History (20 Immutable Snapshots: v1 & v2 for first 10 features) ---
  let seededVersionsCount = 0;
  const versionFeatureLimit = Math.min(10, seededTasks.length);

  for (let i = 0; i < versionFeatureLimit; i++) {
    const task = seededTasks[i];

    // Version 1
    const existingV1 = await db
      .select()
      .from(schema.taskVersions)
      .where(and(eq(schema.taskVersions.taskId, task.id), eq(schema.taskVersions.versionNumber, 1)))
      .get();

    if (!existingV1) {
      await db.insert(schema.taskVersions).values({
        id: crypto.randomUUID(),
        projectId,
        taskId: task.id,
        versionNumber: 1,
        changedBy: seededUsers[0].id,
        changeSummary: "Initial feature request submitted from customer portal",
        snapshot: JSON.stringify({
          id: task.id,
          title: task.title,
          description: task.description,
          status: "triage",
          priority: "Medium",
          impact: task.impact,
          effort: task.effort,
          acceptanceCriteria: task.acceptanceCriteria,
        }),
        createdAt: new Date(Date.now() - 14 * 86400000),
      });
    }
    seededVersionsCount++;

    // Version 2
    const existingV2 = await db
      .select()
      .from(schema.taskVersions)
      .where(and(eq(schema.taskVersions.taskId, task.id), eq(schema.taskVersions.versionNumber, 2)))
      .get();

    if (!existingV2) {
      await db.insert(schema.taskVersions).values({
        id: crypto.randomUUID(),
        projectId,
        taskId: task.id,
        versionNumber: 2,
        changedBy: seededUsers[1].id,
        changeSummary: "Sprint grooming: updated acceptance criteria, impact score, and squad assignments",
        snapshot: JSON.stringify({
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          impact: task.impact,
          effort: task.effort,
          acceptanceCriteria: task.acceptanceCriteria,
        }),
        createdAt: new Date(Date.now() - 2 * 86400000),
      });
    }
    seededVersionsCount++;
  }

  // --- 11. Threaded Comments & @Mentions (12 Comments) ---
  const commentThreads = [
    {
      taskIdx: 0,
      root: {
        userIdx: 0,
        content: "@Alex Mercer Can we ensure the Durable Object coordinator uses the new_sqlite_classes migration pattern?",
        mentions: [1],
      },
      reply: {
        userIdx: 1,
        content: "@Sarah Chen Absolutely. All durable objects are configured with new_sqlite_classes for Cloudflare free-tier compatibility.",
        mentions: [0],
      },
    },
    {
      taskIdx: 1,
      root: {
        userIdx: 2,
        content: "Updated the Figma tokens to match Cyber Slate AAA contrast ratios. Please review the button states.",
        mentions: [],
      },
      reply: {
        userIdx: 5,
        content: "@Elena Rostova The contrast is super sharp. Implementing in Tailwind v4 theme now.",
        mentions: [2],
      },
    },
    {
      taskIdx: 2,
      root: {
        userIdx: 3,
        content: "@Priyah Patel Are the prompt templates sanitized before passing to Workers AI embeddings?",
        mentions: [4],
      },
      reply: {
        userIdx: 4,
        content: "@Marcus Vance Yes, all input is token-truncated and stripped of PII before vector cosine similarity ranking.",
        mentions: [3],
      },
    },
    {
      taskIdx: 3,
      root: {
        userIdx: 6,
        content: "Moving this into Sprint 25 backlog. Dependencies on CORE-101 are resolved.",
        mentions: [],
      },
      reply: {
        userIdx: 7,
        content: "CI pipeline configured. Deployment to staging will trigger automatically on merge.",
        mentions: [],
      },
    },
    {
      taskIdx: 4,
      root: {
        userIdx: 1,
        content: "@David Kim Let's verify D1 parameter batch limits on the multi-tenant migration script.",
        mentions: [5],
      },
      reply: {
        userIdx: 5,
        content: "All bulk operations are chunked in small batches to stay well below the 100 parameter ceiling.",
        mentions: [],
      },
    },
    {
      taskIdx: 5,
      root: {
        userIdx: 0,
        content: "@Zoe Taylor Enterprise customer feedback has been overwhelmingly positive on the fast triage board.",
        mentions: [6],
      },
      reply: {
        userIdx: 6,
        content: "Fantastic! Let's schedule the roadmap showcase for next Wednesday.",
        mentions: [],
      },
    },
  ];

  let seededCommentsCount = 0;

  for (const ct of commentThreads) {
    if (ct.taskIdx < seededTasks.length) {
      const task = seededTasks[ct.taskIdx];
      const rootUser = seededUsers[ct.root.userIdx];
      const rootMentionIds = ct.root.mentions.map((mIdx) => seededUsers[mIdx]?.id).filter(Boolean);

      const rootCommentId = crypto.randomUUID();
      await db.insert(schema.taskComments).values({
        id: rootCommentId,
        projectId,
        taskId: task.id,
        userId: rootUser.id,
        parentId: null,
        content: ct.root.content,
        mentions: JSON.stringify(rootMentionIds),
        createdAt: new Date(Date.now() - 3600000 * 24),
        updatedAt: null,
      });
      seededCommentsCount++;

      const replyUser = seededUsers[ct.reply.userIdx];
      const replyMentionIds = ct.reply.mentions.map((mIdx) => seededUsers[mIdx]?.id).filter(Boolean);

      await db.insert(schema.taskComments).values({
        id: crypto.randomUUID(),
        projectId,
        taskId: task.id,
        userId: replyUser.id,
        parentId: rootCommentId,
        content: ct.reply.content,
        mentions: JSON.stringify(replyMentionIds),
        createdAt: new Date(Date.now() - 3600000 * 12),
        updatedAt: null,
      });
      seededCommentsCount++;
    }
  }

  return c.json({
    success: true,
    projectId,
    projectSlug,
    seeded: {
      users: seededUsers.length,
      teams: seededTeams.length,
      products: seededProducts.length,
      releases: seededReleases.length,
      milestones: seededMilestones.length,
      sprints: seededSprints.length,
      features: seededTasks.length,
      dependencies: seededDependenciesCount,
      versions: seededVersionsCount,
      comments: seededCommentsCount,
    },
  });
}

// POST /api/seed/realistic : Realistic Seeder Endpoint
seedRouter.post("/realistic", handleSeedRealistic);

// Alias POST /api/seed to handleSeedRealistic directly
seedRouter.post("/", handleSeedRealistic);

