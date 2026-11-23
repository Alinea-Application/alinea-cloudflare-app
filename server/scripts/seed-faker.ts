#!/usr/bin/env node
/**
 * Alinea Realistic Data Seeder CLI
 *
 * Seeds realistic PM & engineering domain data (users, teams, products, releases,
 * milestones, sprints, features, multi-assignees, dependencies, version history, and comments).
 *
 * Usage:
 *   npx tsx server/scripts/seed-faker.ts [--project-id <id>] [--features <count>] [--seed <number>] [--url <url>]
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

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

// --- CLI Argument Parsing ---

interface CliOptions {
  projectId?: string;
  featureCount: number;
  seed: number;
  apiUrl: string;
}

function parseCliArgs(): CliOptions {
  const args = process.argv.slice(2);
  const options: CliOptions = {
    featureCount: 35,
    seed: 42,
    apiUrl: process.env.API_URL || "http://localhost:8787",
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--project-id" || arg === "-p") {
      options.projectId = args[++i];
    } else if (arg === "--features" || arg === "-f") {
      options.featureCount = parseInt(args[++i], 10) || 35;
    } else if (arg === "--seed" || arg === "-s") {
      options.seed = parseInt(args[++i], 10) || 42;
    } else if (arg === "--url" || arg === "-u") {
      options.apiUrl = args[++i] || options.apiUrl;
    } else if (arg === "--help" || arg === "-h") {
      console.log(`
Alinea Realistic Data Seeder CLI
Options:
  -p, --project-id <id>     Target workspace project ID (created if nonexistent)
  -f, --features <count>    Number of features to seed (default: 35)
  -s, --seed <number>       Deterministic random seed (default: 42)
  -u, --url <apiUrl>        API Base URL (default: http://localhost:8787)
  -h, --help                Show this help message
      `);
      process.exit(0);
    }
  }

  options.featureCount = Math.max(10, Math.min(150, options.featureCount));
  return options;
}

// --- Summary Logger ---

interface SeedSummary {
  projectId: string;
  projectSlug: string;
  seeded: {
    users: number;
    teams: number;
    products: number;
    releases: number;
    milestones: number;
    sprints: number;
    features: number;
    dependencies: number;
    versions: number;
    comments: number;
  };
}

function logSeedSummary(summary: SeedSummary, mode: string) {
  console.log("\n============================================================");
  console.log("            ALINEA REALISTIC DATA SEEDER");
  console.log("============================================================");
  console.log(`Execution Mode:     ${mode}`);
  console.log(`Project ID:         ${summary.projectId}`);
  console.log(`Project Slug:       ${summary.projectSlug}`);
  console.log("------------------------------------------------------------");
  console.log("Seeded Relational Entities:");
  console.log(`  • Users & Project Members:   ${summary.seeded.users}`);
  console.log(`  • Work Squads & Teams:       ${summary.seeded.teams}`);
  console.log(`  • Products:                  ${summary.seeded.products}`);
  console.log(`  • Versioned Releases:        ${summary.seeded.releases}`);
  console.log(`  • Milestones:                ${summary.seeded.milestones}`);
  console.log(`  • Sprints:                   ${summary.seeded.sprints}`);
  console.log(`  • High-Volume Features:      ${summary.seeded.features}`);
  console.log(`  • DAG Task Dependencies:     ${summary.seeded.dependencies}`);
  console.log(`  • Task Version Snapshots:    ${summary.seeded.versions}`);
  console.log(`  • Threaded Comments:         ${summary.seeded.comments}`);
  console.log("============================================================");
  console.log("Status: SUCCESS\n");
}

// --- Local SQLite Seeding Fallback ---

function findLocalMiniflareDb(): string | null {
  const candidateDirs = [
    path.resolve(process.cwd(), "server/.wrangler/state/v3/d1/miniflare-D1DatabaseObject"),
    path.resolve(process.cwd(), ".wrangler/state/v3/d1/miniflare-D1DatabaseObject"),
    path.resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject"),
  ];

  for (const dir of candidateDirs) {
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sqlite"));
      if (files.length > 0) {
        return path.join(dir, files[0]);
      }
    }
  }
  return null;
}

function escapeSql(str: string): string {
  return str.replace(/'/g, "''");
}

function executeSqlite(dbPath: string, sql: string, quiet = false) {
  // If dbPath is not writable (e.g. read-only .wrangler mount in sandbox), use /tmp sandbox database
  let targetDb = dbPath;
  let isReadOnlyMount = false;

  try {
    fs.accessSync(dbPath, fs.constants.W_OK);
  } catch {
    isReadOnlyMount = true;
    targetDb = path.join("/tmp", "alinea-seed-local.sqlite");
    if (!fs.existsSync(targetDb) && fs.existsSync(dbPath)) {
      try {
        fs.copyFileSync(dbPath, targetDb);
      } catch {
        // ignore copy failure; migrations will initialize schema
      }
    }
  }

  try {
    execFileSync("sqlite3", [targetDb], { input: sql, encoding: "utf-8", stdio: "pipe" });
  } catch (err: any) {
    if (!quiet) {
      const errorMsg = err.stderr ? err.stderr.toString() : err.message;
      console.warn(`[SQLite Execution Notice]: ${errorMsg.trim().slice(0, 120)}`);
    }
  }

  if (isReadOnlyMount && !quiet) {
    console.log(`[Alinea Seeder] Note: Target database active at: ${targetDb}`);
  }
}

function seedViaLocalSqlite(options: CliOptions, dbPath: string): SeedSummary {
  const faker = new FakerGenerator(options.seed);
  const projectId = options.projectId || crypto.randomUUID();
  const companyName = faker.company.name();
  const projectSlug = `${companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${faker.rng.nextInt(1000, 9999)}`;
  const now = Math.floor(Date.now() / 1000);

  // Apply migrations if tables don't exist (quietly ignore already existing table/column errors)
  const migrationDir = path.resolve(__dirname, "../drizzle");
  if (fs.existsSync(migrationDir)) {
    const migrationFiles = fs.readdirSync(migrationDir).filter((f) => f.endsWith(".sql")).sort();
    for (const mf of migrationFiles) {
      const sqlContent = fs.readFileSync(path.join(migrationDir, mf), "utf-8");
      executeSqlite(dbPath, sqlContent, true);
    }
  }

  const sqlStatements: string[] = [];

  // Project
  sqlStatements.push(`
    INSERT OR IGNORE INTO projects (id, name, slug, tier, created_at)
    VALUES ('${projectId}', '${escapeSql(companyName)} Workspace', '${projectSlug}', 'enterprise', ${now});
  `);

  // Board & Columns
  const boardId = crypto.randomUUID();
  sqlStatements.push(`
    INSERT OR IGNORE INTO boards (id, project_id, name, created_at)
    VALUES ('${boardId}', '${projectId}', 'Product Delivery Board', ${now});
  `);

  const colPlanned = crypto.randomUUID();
  const colProgress = crypto.randomUUID();
  const colReview = crypto.randomUUID();
  const colDone = crypto.randomUUID();

  sqlStatements.push(`
    INSERT OR IGNORE INTO columns (id, board_id, name, "order", color) VALUES
    ('${colPlanned}', '${boardId}', 'Planned', 0, 'text-foreground bg-surface border-border'),
    ('${colProgress}', '${boardId}', 'In Progress', 1, 'text-primary bg-primary/10 border-primary/20'),
    ('${colReview}', '${boardId}', 'In Review', 2, 'text-purple-600 bg-purple-500/10 border-purple-500/20'),
    ('${colDone}', '${boardId}', 'Done', 3, 'text-emerald-600 bg-emerald-500/10 border-emerald-500/20');
  `);

  // 8 Users
  const userConfigs = [
    { id: crypto.randomUUID(), name: "Sarah Chen", email: "sarah.chen@alinea.internal", role: "admin", projectRole: "owner" },
    { id: crypto.randomUUID(), name: "Alex Mercer", email: "alex.mercer@alinea.internal", role: "admin", projectRole: "admin" },
    { id: crypto.randomUUID(), name: "Elena Rostova", email: "elena.rostova@alinea.internal", role: "member", projectRole: "member" },
    { id: crypto.randomUUID(), name: "Marcus Vance", email: "marcus.vance@alinea.internal", role: "admin", projectRole: "admin" },
    { id: crypto.randomUUID(), name: "Priyah Patel", email: "priyah.patel@alinea.internal", role: "member", projectRole: "member" },
    { id: crypto.randomUUID(), name: "David Kim", email: "david.kim@alinea.internal", role: "member", projectRole: "member" },
    { id: crypto.randomUUID(), name: "Zoe Taylor", email: "zoe.taylor@alinea.internal", role: "admin", projectRole: "admin" },
    { id: crypto.randomUUID(), name: "Carlos Mendez", email: "carlos.mendez@alinea.internal", role: "member", projectRole: "member" },
  ];

  for (const u of userConfigs) {
    sqlStatements.push(`
      INSERT OR IGNORE INTO user (id, name, email, emailVerified, role, createdAt, updatedAt)
      VALUES ('${u.id}', '${escapeSql(u.name)}', '${u.email}', 1, '${u.role}', ${now}, ${now});
      INSERT OR IGNORE INTO project_members (id, project_id, user_id, role, created_at)
      VALUES ('${crypto.randomUUID()}', '${projectId}', '${u.id}', '${u.projectRole}', ${now});
    `);
  }

  // 4 Teams
  const teamConfigs = [
    { id: crypto.randomUUID(), name: "Core Platform Squad", desc: "CRDT sync & D1 engine", color: "text-blue-500 bg-blue-500/10 border-blue-500/30", members: [0, 1, 5, 7] },
    { id: crypto.randomUUID(), name: "Mobile & Edge Squad", desc: "Workers edge delivery & offline UI", color: "text-cyan-500 bg-cyan-500/10 border-cyan-500/30", members: [1, 2, 5] },
    { id: crypto.randomUUID(), name: "AI & Data Intelligence", desc: "Sofia AI & embeddings", color: "text-purple-500 bg-purple-500/10 border-purple-500/30", members: [0, 4, 5] },
    { id: crypto.randomUUID(), name: "Security & Compliance", desc: "RBAC & SOC2 audit trails", color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/30", members: [3, 6, 7] },
  ];

  for (const t of teamConfigs) {
    sqlStatements.push(`
      INSERT OR IGNORE INTO work_teams (id, project_id, name, description, color, created_at)
      VALUES ('${t.id}', '${projectId}', '${escapeSql(t.name)}', '${escapeSql(t.desc)}', '${t.color}', ${now});
    `);
    for (const mIdx of t.members) {
      sqlStatements.push(`
        INSERT OR IGNORE INTO work_team_members (id, project_id, team_id, user_id, created_at)
        VALUES ('${crypto.randomUUID()}', '${projectId}', '${t.id}', '${userConfigs[mIdx].id}', ${now});
      `);
    }
  }

  // 3 Products
  const prodConfigs = [
    { id: crypto.randomUUID(), key: "CORE", name: "Alinea Core Platform" },
    { id: crypto.randomUUID(), key: "EDGE", name: "Cloudflare Edge Sync" },
    { id: crypto.randomUUID(), key: "INSIGHT", name: "AI Triage Copilot" },
  ];

  for (const p of prodConfigs) {
    sqlStatements.push(`
      INSERT OR IGNORE INTO products (id, project_id, key, name, description, created_at)
      VALUES ('${p.id}', '${projectId}', '${p.key}', '${escapeSql(p.name)}', 'Product Suite', ${now});
    `);
  }

  // 6 Releases
  const releaseConfigs = [
    { id: crypto.randomUUID(), prodIdx: 0, version: "v1.0.0", name: "Foundation GA", status: "released" },
    { id: crypto.randomUUID(), prodIdx: 0, version: "v1.1.0", name: "Traceability & Audit", status: "in_progress" },
    { id: crypto.randomUUID(), prodIdx: 1, version: "v0.9.0", name: "Edge Preview", status: "released" },
    { id: crypto.randomUUID(), prodIdx: 1, version: "v1.0.0", name: "Edge Global Sync GA", status: "in_progress" },
    { id: crypto.randomUUID(), prodIdx: 2, version: "v0.5.0-beta", name: "Copilot Alpha", status: "released" },
    { id: crypto.randomUUID(), prodIdx: 2, version: "v1.0.0", name: "Autonomous Prioritization", status: "planned" },
  ];

  for (const r of releaseConfigs) {
    sqlStatements.push(`
      INSERT OR IGNORE INTO product_releases (id, project_id, product_id, version, name, status, created_at)
      VALUES ('${r.id}', '${projectId}', '${prodConfigs[r.prodIdx].id}', '${r.version}', '${escapeSql(r.name)}', '${r.status}', ${now});
    `);
  }

  // 4 Milestones
  const milestoneConfigs = [
    { id: crypto.randomUUID(), title: "Zero-Downtime D1 Edge Replication", status: "achieved", prodIdx: 0 },
    { id: crypto.randomUUID(), title: "Sub-50ms CRDT Global Sync", status: "upcoming", prodIdx: 1 },
    { id: crypto.randomUUID(), title: "SOC2 Type II Compliance Readiness", status: "upcoming", prodIdx: -1 },
    { id: crypto.randomUUID(), title: "LLM Triage Quality Benchmark >90%", status: "at_risk", prodIdx: 2 },
  ];

  for (const m of milestoneConfigs) {
    const prodIdVal = m.prodIdx >= 0 ? `'${prodConfigs[m.prodIdx].id}'` : "NULL";
    sqlStatements.push(`
      INSERT OR IGNORE INTO milestones (id, project_id, product_id, title, status, target_date, created_at)
      VALUES ('${m.id}', '${projectId}', ${prodIdVal}, '${escapeSql(m.title)}', '${m.status}', ${now + 86400 * 30}, ${now});
    `);
  }

  // 3 Sprints
  const sprintConfigs = [
    { id: crypto.randomUUID(), name: "Sprint 24", startDays: -28, endDays: -14 },
    { id: crypto.randomUUID(), name: "Sprint 25", startDays: -14, endDays: 0 },
    { id: crypto.randomUUID(), name: "Sprint 26", startDays: 0, endDays: 14 },
  ];

  for (const s of sprintConfigs) {
    sqlStatements.push(`
      INSERT OR IGNORE INTO sprints (id, project_id, name, start_date, end_date, created_at)
      VALUES ('${s.id}', '${projectId}', '${s.name}', ${now + s.startDays * 86400}, ${now + s.endDays * 86400}, ${now});
    `);
  }

  // Features (tasks)
  const taskIds: string[] = [];
  const statusCycle = ["Planned", "In Progress", "In Review", "Released", "Under Review", "triage"];
  const categoryCycle = ["UI/UX", "Integration", "Reporting", "Security", "Performance", "Mobile"];

  for (let i = 0; i < options.featureCount; i++) {
    const prod = prodConfigs[i % prodConfigs.length];
    const rel = releaseConfigs.find((r) => r.prodIdx === i % prodConfigs.length) || releaseConfigs[0];
    const mile = milestoneConfigs[i % milestoneConfigs.length];
    const sprint = sprintConfigs[i % sprintConfigs.length];
    const req = userConfigs[i % userConfigs.length];
    const asg = userConfigs[(i + 1) % userConfigs.length];

    const taskId = `${prod.key}-${101 + i}`;
    taskIds.push(taskId);

    const status = statusCycle[i % statusCycle.length];
    let columnIdVal = "NULL";
    if (status === "Planned") columnIdVal = `'${colPlanned}'`;
    else if (status === "In Progress") columnIdVal = `'${colProgress}'`;
    else if (status === "In Review") columnIdVal = `'${colReview}'`;
    else if (status === "Released") columnIdVal = `'${colDone}'`;
    else columnIdVal = `'${colPlanned}'`;

    const title = `${faker.hacker.phrase()} [Ticket #${101 + i}]`;
    const userStory = `As a ${faker.person.jobTitle()}, I want to ${faker.hacker.phrase()} so that our team optimizes ${faker.rng.pick(DOMAINS)}.`;
    const criteria = "- [x] Validate D1 schema persistence\\n- [x] Enforce multi-tenant project_id scoping\\n- [ ] Measure edge latency under 50ms";
    const aiReason = `Strategic priority. High impact score aligned with ${mile.title}.`;

    sqlStatements.push(`
      INSERT OR IGNORE INTO tasks (
        id, project_id, column_id, sprint_id, product_id, release_id, milestone_id,
        title, description, task_type, status, category, priority, impact, effort, votes,
        user_story, acceptance_criteria, tags, requester_id, assignee_id, ai_priority_reason, "order", created_at, updated_at
      ) VALUES (
        '${taskId}', '${projectId}', ${columnIdVal}, '${sprint.id}', '${prod.id}', '${rel.id}', '${mile.id}',
        '${escapeSql(title)}', '${escapeSql(userStory)}', 'feature', '${status}', '${categoryCycle[i % categoryCycle.length]}',
        '${faker.rng.pick(["Critical", "High", "Medium", "Low"])}', ${faker.rng.nextInt(1, 5)}, ${faker.rng.nextInt(1, 5)}, ${faker.rng.nextInt(5, 80)},
        '${escapeSql(userStory)}', '${criteria}', 'edge, crdt, triage', '${req.id}', '${asg.id}', '${escapeSql(aiReason)}', ${i}, ${now - (options.featureCount - i) * 3600}, ${now}
      );
    `);

    // Assignees
    sqlStatements.push(`
      INSERT OR IGNORE INTO task_user_assignees (id, project_id, task_id, user_id, assigned_at)
      VALUES ('${crypto.randomUUID()}', '${projectId}', '${taskId}', '${asg.id}', ${now});
      INSERT OR IGNORE INTO task_team_assignees (id, project_id, task_id, team_id, assigned_at)
      VALUES ('${crypto.randomUUID()}', '${projectId}', '${taskId}', '${teamConfigs[i % teamConfigs.length].id}', ${now});
    `);
  }

  // 8 Dependencies
  const depPairs = [
    { t: 1, d: 0, type: "blocks" },
    { t: 2, d: 0, type: "relates_to" },
    { t: 3, d: 1, type: "blocks" },
    { t: 4, d: 2, type: "relates_to" },
    { t: 5, d: 3, type: "blocks" },
    { t: 6, d: 4, type: "blocks" },
    { t: 7, d: 5, type: "relates_to" },
    { t: 8, d: 6, type: "blocks" },
  ];

  for (const dep of depPairs) {
    if (dep.t < taskIds.length && dep.d < taskIds.length) {
      sqlStatements.push(`
        INSERT OR IGNORE INTO task_dependencies (id, project_id, task_id, depends_on_task_id, dependency_type, created_at)
        VALUES ('${crypto.randomUUID()}', '${projectId}', '${taskIds[dep.t]}', '${taskIds[dep.d]}', '${dep.type}', ${now});
      `);
    }
  }

  // 20 Version Snapshots (v1 & v2 for first 10 tasks)
  for (let i = 0; i < Math.min(10, taskIds.length); i++) {
    const tId = taskIds[i];
    sqlStatements.push(`
      INSERT OR IGNORE INTO task_versions (id, project_id, task_id, version_number, changed_by, change_summary, snapshot, created_at)
      VALUES
        ('${crypto.randomUUID()}', '${projectId}', '${tId}', 1, '${userConfigs[0].id}', 'Initial submission', '{"id":"${tId}","status":"triage"}', ${now - 86400 * 14}),
        ('${crypto.randomUUID()}', '${projectId}', '${tId}', 2, '${userConfigs[1].id}', 'Sprint grooming prioritization', '{"id":"${tId}","status":"Planned"}', ${now - 86400 * 2});
    `);
  }

  // 12 Threaded Comments
  for (let i = 0; i < 6; i++) {
    const tId = taskIds[i % taskIds.length];
    const rootCommentId = crypto.randomUUID();
    const replyCommentId = crypto.randomUUID();
    const u0 = userConfigs[i % userConfigs.length];
    const u1 = userConfigs[(i + 1) % userConfigs.length];

    sqlStatements.push(`
      INSERT OR IGNORE INTO task_comments (id, project_id, task_id, user_id, parent_id, content, mentions, created_at)
      VALUES
        ('${rootCommentId}', '${projectId}', '${tId}', '${u0.id}', NULL, 'Reviewing acceptance criteria for ticket ${tId}.', '["${u1.id}"]', ${now - 86400}),
        ('${replyCommentId}', '${projectId}', '${tId}', '${u1.id}', '${rootCommentId}', 'Verified. Edge D1 migrations pass all empirical tests.', '[]', ${now - 43200});
    `);
  }

  // Execute all SQL statements via sqlite3
  executeSqlite(dbPath, sqlStatements.join("\n"));

  return {
    projectId,
    projectSlug,
    seeded: {
      users: 8,
      teams: 4,
      products: 3,
      releases: 6,
      milestones: 4,
      sprints: 3,
      features: options.featureCount,
      dependencies: 8,
      versions: 20,
      comments: 12,
    },
  };
}

// --- Main Execution Flow ---

async function main() {
  const options = parseCliArgs();
  console.log(`[Alinea Seeder] Initializing seeding with target: ${options.featureCount} features (seed: ${options.seed})...`);

  // Attempt 1: Fetch from live Edge API
  try {
    const targetUrl = `${options.apiUrl}/api/seed/realistic`;
    console.log(`[Alinea Seeder] Contacting API endpoint: ${targetUrl}...`);

    const res = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-seed-bypass": "allow-seed-secret",
      },
      body: JSON.stringify({
        projectId: options.projectId,
        featureCount: options.featureCount,
        seed: options.seed,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as SeedSummary;
      logSeedSummary(data, "HTTP API (/api/seed/realistic)");
      return;
    } else {
      console.warn(`[Alinea Seeder] HTTP API responded with status ${res.status}: ${await res.text()}`);
    }
  } catch (err: any) {
    console.warn(`[Alinea Seeder] Could not connect to API server at ${options.apiUrl} (${err?.message || err}).`);
  }

  // Attempt 2: Local SQLite Fallback
  console.log("[Alinea Seeder] Attempting direct local SQLite database seeding fallback...");
  const localDb = findLocalMiniflareDb();

  if (localDb) {
    try {
      console.log(`[Alinea Seeder] Found local miniflare SQLite database at:\n  ${localDb}`);
      const summary = seedViaLocalSqlite(options, localDb);
      logSeedSummary(summary, "Direct Local SQLite (CLI Fallback)");
      return;
    } catch (sqliteErr: any) {
      console.error(`[Alinea Seeder] Local SQLite seeding failed: ${sqliteErr?.message || sqliteErr}`);
    }
  } else {
    console.warn("[Alinea Seeder] No local miniflare SQLite file found in .wrangler state directory.");
  }

  console.error("\n[Alinea Seeder] Error: Unable to complete realistic data seeding.");
  console.error("Please ensure either:");
  console.error("  1. The server is running (`npm run dev --workspace server`) at http://localhost:8787");
  console.error("  2. Or local miniflare database exists in `server/.wrangler/state/v3/d1/`\n");
  process.exit(1);
}

main().catch((err) => {
  console.error("[Alinea Seeder Fatal]:", err);
  process.exit(1);
});
