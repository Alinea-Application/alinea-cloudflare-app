import { useQuery } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import {
  TrendingUp,
  Clock,
  CheckCircle2,
  Users,
  KanbanSquare,
  ArrowRight,
  Layers,
  Target,
  Sparkles,
  BarChart2
} from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';

interface MetricCategoryBreakdown {
  category: string;
  count: number;
  percentage: number;
}

interface WorkloadItem {
  assigneeId: string;
  assigneeName: string;
  taskCount: number;
}

interface AnalyticsMetrics {
  totalFeatures: number;
  approvalRatio: number;
  leadTimeDays: number;
  cycleTimeDays: number;
  workload: WorkloadItem[];
  roadmapCompletion: number;
  categories: Record<string, number>;
  categoryDistribution: Record<string, number>;
  categoryBreakdown: MetricCategoryBreakdown[];
  statusDistribution: {
    triage: number;
    backlog: number;
    todo: number;
    in_progress: number;
    done: number;
  };
}

export function Dashboard() {
  const { data: session, isPending: isAuthPending } = authClient.useSession();
  const navigate = useNavigate();
  const { currentProject } = useProjectStore();
  const projectId = currentProject?.id;

  const { data: metrics, isLoading: isMetricsLoading, isError } = useQuery<AnalyticsMetrics>({
    queryKey: ['analytics-metrics', projectId],
    queryFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/analytics/metrics?projectId=${projectId}`,
        {
          credentials: 'include',
        }
      );
      if (!res.ok) {
        throw new Error('Failed to fetch analytics metrics');
      }
      return res.json();
    },
    enabled: !!projectId,
  });

  if (isAuthPending) {
    return (
      <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-foreground">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-[14px] text-secondary-foreground">Loading session...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    navigate('/login');
    return null;
  }

  if (isMetricsLoading && !metrics) {
    return (
      <div className="space-y-8 w-full pb-12 animate-pulse">
        <div className="h-20 bg-surface rounded-xl border border-border" />
        <div className="h-32 bg-surface rounded-xl border border-border" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="h-28 bg-surface rounded-xl border border-border" />
          <div className="h-28 bg-surface rounded-xl border border-border" />
          <div className="h-28 bg-surface rounded-xl border border-border" />
          <div className="h-28 bg-surface rounded-xl border border-border" />
        </div>
      </div>
    );
  }

  const projectSlug = currentProject?.slug || 'default';
  const totalFeatures = metrics?.totalFeatures ?? 0;
  const approvalRatio = metrics?.approvalRatio ?? 0;
  const leadTimeDays = metrics?.leadTimeDays ?? 0;
  const cycleTimeDays = metrics?.cycleTimeDays ?? 0;
  const roadmapCompletion = metrics?.roadmapCompletion ?? 0;
  const statusDistribution = metrics?.statusDistribution ?? {
    triage: 0,
    backlog: 0,
    todo: 0,
    in_progress: 0,
    done: 0,
  };
  const categoryBreakdown = metrics?.categoryBreakdown ?? [];
  const workload = metrics?.workload ?? [];

  return (
    <div className="space-y-8 w-full pb-12">
      {/* Header with Persona Context (Inês: Scrum Master & Facilitator) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-primary-container text-primary border border-primary/20">
              Facilitator Velocity Hub
            </span>
            <span className="text-xs text-muted-foreground">US-27 to US-32</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Delivery Analytics & Metrics
          </h1>
          <p className="text-secondary-foreground text-[14px] mt-1">
            Real-time delivery velocity, triage throughput, and roadmap completion for{' '}
            <span className="font-semibold text-foreground">{currentProject?.name || 'Workspace'}</span>.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => navigate(`/${projectSlug}/triage`)}
            className="flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-primary" />
            <span>Triage Pool</span>
          </Button>
          <Button
            onClick={() => navigate(`/${projectSlug}/board`)}
            className="flex items-center gap-2"
          >
            <KanbanSquare className="w-4 h-4" />
            <span>Kanban Board</span>
          </Button>
        </div>
      </div>

      {/* Main Delivery Progress Bar (Roadmap completion %) */}
      <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              <h2 className="text-[16px] font-semibold text-foreground">
                Roadmap Delivery Progress
              </h2>
            </div>
            <p className="text-[13px] text-secondary-foreground mt-0.5">
              Completed and delivered features vs total planned scope
            </p>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-foreground tracking-tight font-mono">
              {roadmapCompletion}%
            </span>
            <span className="text-xs text-muted-foreground uppercase tracking-wide">Delivered</span>
          </div>
        </div>

        {/* Accessible Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={roadmapCompletion}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Roadmap delivery completion percentage"
          className="w-full bg-surface-highest h-3.5 rounded-full overflow-hidden p-0.5 border border-border"
        >
          <div
            className="bg-primary h-full rounded-full transition-all duration-700 ease-out"
            style={{ width: `${Math.min(100, Math.max(0, roadmapCompletion))}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-border/60 text-xs">
          <div>
            <span className="text-muted-foreground block">Delivered Items</span>
            <span className="text-sm font-semibold text-foreground font-mono">
              {statusDistribution.done} / {totalFeatures}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block">Active In-Flight</span>
            <span className="text-sm font-semibold text-foreground font-mono">
              {statusDistribution.in_progress}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block">Ready in Backlog</span>
            <span className="text-sm font-semibold text-foreground font-mono">
              {statusDistribution.todo + statusDistribution.backlog}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block">Pending Triage</span>
            <span className="text-sm font-semibold text-foreground font-mono">
              {statusDistribution.triage}
            </span>
          </div>
        </div>
      </div>

      {/* Summary KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* KPI 1: Total Features */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm hover:border-border transition-colors">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-secondary-foreground tracking-wide uppercase">
              Total Features
            </span>
            <div className="p-2 rounded-lg bg-surface-high border border-border">
              <Layers className="w-4 h-4 text-primary" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-foreground tracking-tight font-mono">
              {totalFeatures}
            </span>
            <span className="text-xs text-muted-foreground">work items</span>
          </div>
          <p className="text-xs text-secondary-foreground mt-2">
            Scope across backlog, board & triage
          </p>
        </div>

        {/* KPI 2: Approval Ratio */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm hover:border-border transition-colors">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-secondary-foreground tracking-wide uppercase">
              Approval Ratio
            </span>
            <div className="p-2 rounded-lg bg-surface-high border border-border">
              <TrendingUp className="w-4 h-4 text-primary" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-foreground tracking-tight font-mono">
              {approvalRatio}%
            </span>
            <span className="text-xs text-primary font-medium">approved</span>
          </div>
          <p className="text-xs text-secondary-foreground mt-2">
            Promoted from customer feedback triage
          </p>
        </div>

        {/* KPI 3: Lead Time */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm hover:border-border transition-colors">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-secondary-foreground tracking-wide uppercase">
              Avg Lead Time
            </span>
            <div className="p-2 rounded-lg bg-surface-high border border-border">
              <Clock className="w-4 h-4 text-accent-info" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-foreground tracking-tight font-mono">
              {leadTimeDays}
            </span>
            <span className="text-xs text-muted-foreground">days</span>
          </div>
          <p className="text-xs text-secondary-foreground mt-2">
            Request creation to final delivery
          </p>
        </div>

        {/* KPI 4: Cycle Time */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm hover:border-border transition-colors">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-secondary-foreground tracking-wide uppercase">
              Avg Cycle Time
            </span>
            <div className="p-2 rounded-lg bg-surface-high border border-border">
              <CheckCircle2 className="w-4 h-4 text-accent-warning" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-foreground tracking-tight font-mono">
              {cycleTimeDays}
            </span>
            <span className="text-xs text-muted-foreground">days</span>
          </div>
          <p className="text-xs text-secondary-foreground mt-2">
            Active developer in-progress duration
          </p>
        </div>
      </div>

      {/* Status Distribution Cards */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-[16px] font-semibold text-foreground">Status Pipeline Breakdown</h2>
            <p className="text-[13px] text-secondary-foreground">
              Work item volume across all Kanban and triage lifecycle stages
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {/* Triage */}
          <div className="bg-surface border border-border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-accent-warning uppercase tracking-wide">
                Triage
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-accent-warning/15 text-accent-warning border border-accent-warning/30 font-mono font-medium">
                {totalFeatures > 0 ? Math.round((statusDistribution.triage / totalFeatures) * 100) : 0}%
              </span>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {statusDistribution.triage}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Awaiting PM review</p>
          </div>

          {/* Backlog */}
          <div className="bg-surface border border-border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-secondary-foreground uppercase tracking-wide">
                Backlog
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-surface-highest text-secondary-foreground border border-border font-mono font-medium">
                {totalFeatures > 0 ? Math.round((statusDistribution.backlog / totalFeatures) * 100) : 0}%
              </span>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {statusDistribution.backlog}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Groomed & estimated</p>
          </div>

          {/* To Do */}
          <div className="bg-surface border border-border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-secondary-foreground uppercase tracking-wide">
                To Do
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-surface-highest text-secondary-foreground border border-border font-mono font-medium">
                {totalFeatures > 0 ? Math.round((statusDistribution.todo / totalFeatures) * 100) : 0}%
              </span>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {statusDistribution.todo}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Committed to sprint</p>
          </div>

          {/* In Progress */}
          <div className="bg-surface border border-border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-accent-info uppercase tracking-wide">
                In Progress
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-accent-info/15 text-accent-info border border-accent-info/30 font-mono font-medium">
                {totalFeatures > 0 ? Math.round((statusDistribution.in_progress / totalFeatures) * 100) : 0}%
              </span>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {statusDistribution.in_progress}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Active developer work</p>
          </div>

          {/* Done */}
          <div className="bg-surface border border-border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-primary uppercase tracking-wide">
                Done
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary-container text-primary border border-primary/20 font-mono font-medium">
                {totalFeatures > 0 ? Math.round((statusDistribution.done / totalFeatures) * 100) : 0}%
              </span>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {statusDistribution.done}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Verified & shipped</p>
          </div>
        </div>
      </div>

      {/* Two Column Layout: Category Breakdown & Workload Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown with Percentage Bars */}
        <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-primary" />
              <h2 className="text-[16px] font-semibold text-foreground">
                Category Distribution
              </h2>
            </div>
            <span className="text-xs text-muted-foreground">US-28 Breakdown</span>
          </div>

          <p className="text-[13px] text-secondary-foreground mb-5">
            Features categorized by technical and product domains
          </p>

          <div className="space-y-4">
            {categoryBreakdown.map((item) => (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{item.category}</span>
                  <div className="flex items-center gap-2 font-mono">
                    <span className="text-secondary-foreground">{item.count} items</span>
                    <span className="text-muted-foreground">({item.percentage}%)</span>
                  </div>
                </div>
                <div className="w-full bg-surface-highest h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Team Workload Breakdown */}
        <div className="bg-surface border border-border rounded-xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                <h2 className="text-[16px] font-semibold text-foreground">
                  Team Workload & Capacity
                </h2>
              </div>
              <span className="text-xs text-muted-foreground">US-31 Allocation</span>
            </div>

            <p className="text-[13px] text-secondary-foreground mb-5">
              Work item volume assigned per builder on active sprint deliverables
            </p>

            {workload.length === 0 ? (
              <div className="text-center py-8 text-secondary-foreground text-xs bg-surface-high border border-border rounded-lg p-6">
                No assigned tasks yet. Open the Kanban Board to delegate items.
              </div>
            ) : (
              <div className="space-y-3.5">
                {workload.slice(0, 5).map((member) => {
                  const pct = totalFeatures > 0 ? Math.round((member.taskCount / totalFeatures) * 100) : 0;
                  return (
                    <div
                      key={member.assigneeId}
                      className="p-3 rounded-lg bg-surface-high border border-border flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-primary-container text-primary border border-primary/20 flex items-center justify-center font-bold text-xs shrink-0">
                          {member.assigneeName.charAt(0).toUpperCase()}
                        </div>
                        <div className="truncate">
                          <span className="text-[13px] font-medium text-foreground block truncate">
                            {member.assigneeName}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {pct}% of total project scope
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-sm font-bold text-foreground font-mono">
                          {member.taskCount}
                        </span>
                        <span className="text-xs text-muted-foreground ml-1">tasks</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 mt-6 border-t border-border flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Total active contributors: {workload.filter((w) => w.assigneeId !== 'unassigned').length}
            </span>
            <Link
              to={`/${projectSlug}/team`}
              className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
            >
              <span>Manage Team</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {isError && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs">
          Notice: Failed to refresh metrics. Displaying cached workspace telemetry.
        </div>
      )}
    </div>
  );
}
