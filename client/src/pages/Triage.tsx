import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useProjectStore } from '../store/projectStore';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  ThumbsUp,
  ArrowRight,
  Check,
  Sparkles,
  Zap,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import * as Y from 'yjs';
import YPartyKitProvider from 'y-partyserver/provider';

interface Feature {
  id: string;
  title: string;
  description: string;
  status: string;
  votes: number;
  category?: string;
  priority?: string;
  impact?: number;
  effort?: number;
  userStory?: string;
  acceptanceCriteria?: string;
  tags?: string;
  aiPriorityReason?: string | null;
}

interface PrioritySuggestion {
  suggestedPriority: string;
  suggestedImpact: number;
  suggestedEffort: number;
  rationale: string;
  isAiGenerated: boolean;
  source: 'workers-ai' | 'heuristic-fallback';
  requiresHumanConfirmation: boolean;
}

interface Column {
  id: string;
  name: string;
}

interface BoardType {
  id: string;
  name: string;
  columns: Column[];
}

export default function Triage() {
  const { currentProject } = useProjectStore();
  const projectId = currentProject?.id;
  const queryClient = useQueryClient();
  const apiUrl = import.meta.env.VITE_API_URL || '';

  // Selected feature for story generation & approval modal
  const [selectedFeature, setSelectedFeature] = useState<Feature | null>(null);
  const [isApproveOpen, setIsApproveOpen] = useState(false);

  // Editable story & criteria state in modal
  const [userStory, setUserStory] = useState('');
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('');
  const [priority, setPriority] = useState<string>('Medium');
  const [impact, setImpact] = useState<number>(3);
  const [effort, setEffort] = useState<number>(3);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const [cacheStatus, setCacheStatus] = useState<{
    cached: boolean;
    quotaConsumed: number;
  } | null>(null);

  // AI Priority Suggestion state (RF14, RNF30, RNF31, RNF32)
  const [aiPrioritySuggestion, setAiPrioritySuggestion] = useState<PrioritySuggestion | null>(null);
  const [isSuggestingPriority, setIsSuggestingPriority] = useState(false);
  const [aiPriorityReason, setAiPriorityReason] = useState<string | null>(null);

  // Target board & column state
  const [selectedBoardId, setSelectedBoardId] = useState<string>('');
  const [selectedColumnId, setSelectedColumnId] = useState<string>('');

  // Fetch triage feature requests (status = 'Trending' or 'triage')
  const { data: features = [], isLoading: isLoadingFeatures } = useQuery<Feature[]>({
    queryKey: ['features', projectId, 'triage'],
    queryFn: async () => {
      const res = await fetch(`${apiUrl}/api/features?projectId=${projectId}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch features');
      const data = (await res.json()) as Feature[];
      return data.filter((f) => f.status === 'Under Review' || f.status === 'Trending' || f.status === 'triage');
    },
    enabled: !!projectId,
  });

  // Fetch boards and columns for target destination
  const { data: boards = [] } = useQuery<BoardType[]>({
    queryKey: ['boards', projectId],
    queryFn: async () => {
      const res = await fetch(
        `${apiUrl}/api/projects/boards?projectId=${projectId}`,
        { credentials: 'include' }
      );
      if (!res.ok) throw new Error('Failed to fetch boards');
      const data = (await res.json()) as BoardType[];
      if (data.length > 0 && !selectedBoardId) {
        setSelectedBoardId(data[0].id);
        if (data[0].columns.length > 0) {
          setSelectedColumnId(data[0].columns[0].id);
        }
      }
      return data;
    },
    enabled: !!projectId,
  });

  // Fetch live workspace tier & AI quota information
  const { data: workspaceSettings } = useQuery({
    queryKey: ['workspace-quota', projectId],
    queryFn: async () => {
      const res = await fetch(
        `${apiUrl}/api/settings/workspace?projectId=${projectId}`,
        { credentials: 'include' }
      );
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!projectId,
  });

  // Open modal and prefill initial state
  const handleOpenApproveModal = (feature: Feature) => {
    setSelectedFeature(feature);
    setPriority(feature.priority || 'Medium');
    setImpact(feature.impact ?? 3);
    setEffort(feature.effort ?? 3);
    setUserStory(feature.userStory || '');
    setAcceptanceCriteria(feature.acceptanceCriteria || '');
    setCacheStatus(null);
    setAiPrioritySuggestion(null);
    setAiPriorityReason(feature.aiPriorityReason || null);
    setIsApproveOpen(true);

    // If story already exists on the feature, mark as cached
    if (feature.userStory && feature.acceptanceCriteria) {
      setCacheStatus({ cached: true, quotaConsumed: 0 });
    }
  };

  // AI Priority Suggestion Handler (RF14, RNF30, RNF31, RNF32)
  const handleSuggestPriority = async (featureId?: string) => {
    const target = featureId
      ? features.find((f) => f.id === featureId) || selectedFeature
      : selectedFeature;
    const targetId = featureId || selectedFeature?.id;
    if (!targetId) return;

    if (featureId && (!selectedFeature || selectedFeature.id !== featureId)) {
      if (target) {
        handleOpenApproveModal(target);
      }
    }

    setIsSuggestingPriority(true);
    try {
      const res = await fetch(`${apiUrl}/api/features/${targetId}/suggest-priority`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ projectId }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to generate priority suggestion');
      }

      const data = (await res.json()) as PrioritySuggestion;
      setAiPrioritySuggestion(data);

      if (data.source === 'heuristic-fallback') {
        toast.info('Offline heuristic recommendation ready for review (RNF32 Fallback)');
      } else {
        toast.success('AI priority suggestion ready for review');
      }
    } catch (err: any) {
      toast.error(err.message || 'Priority suggestion failed. You can set priority manually.');
    } finally {
      setIsSuggestingPriority(false);
    }
  };

  // RNF31: Human Confirmation handlers
  const handleApplyAiSuggestion = () => {
    if (!aiPrioritySuggestion) return;
    setPriority(aiPrioritySuggestion.suggestedPriority);
    setImpact(aiPrioritySuggestion.suggestedImpact);
    setEffort(aiPrioritySuggestion.suggestedEffort);
    setAiPriorityReason(aiPrioritySuggestion.rationale);
    setAiPrioritySuggestion(null);
    toast.success('AI recommendation applied. Click Confirm to persist to board.');
  };

  const handleDismissAiSuggestion = () => {
    setAiPrioritySuggestion(null);
  };

  // Generate / Fetch User Story via Sofia Metered Engine with D1 Caching
  const handleGenerateStory = async () => {
    if (!selectedFeature) return;
    setIsGeneratingStory(true);

    try {
      const res = await fetch(
        `${apiUrl}/api/features/${selectedFeature.id}/generate-story`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ projectId }),
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (res.status === 429) {
          toast.error(
            `Daily AI quota exceeded (${errData.usage}/${errData.limit}). Upgrade tier in Settings!`
          );
        } else {
          toast.error(errData.error || 'AI specification service is currently unavailable.');
        }
        return;
      }

      const data = await res.json();
      setUserStory(data.userStory);
      setAcceptanceCriteria(data.acceptanceCriteria);
      setCacheStatus({
        cached: data.cached,
        quotaConsumed: data.quotaConsumed,
      });

      if (data.cached) {
        toast.info('Loaded from Cache (0 AI credits consumed)');
      } else {
        toast.success('Generated by AI (1 credit consumed)');
      }

      // Invalidate quota query to refresh daily usage meter
      queryClient.invalidateQueries({ queryKey: ['workspace-quota', projectId] });
    } catch {
      toast.error('Network error while generating story');
    } finally {
      setIsGeneratingStory(false);
    }
  };

  // Push to Board Mutation: updates D1 task and dispatches Yjs CRDT update
  const pushMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFeature || !selectedBoardId || !selectedColumnId) {
        throw new Error('Please select both a target board and column');
      }

      // 1. Update task in D1 via PATCH /api/features/:id
      const res = await fetch(`${apiUrl}/api/features/${selectedFeature.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          status: 'Planned',
          columnId: selectedColumnId,
          priority,
          impact,
          effort,
          userStory,
          acceptanceCriteria,
          aiPriorityReason: aiPriorityReason || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update feature');
      }

      // 2. Dual persistence: Yjs CRDT broadcast to live Partyserver board
      try {
        const doc = new Y.Doc();
        const wsHost = (apiUrl || 'http://localhost:8787').replace(/^https?:\/\//, '');

        const provider = new YPartyKitProvider(
          wsHost,
          `board-${selectedBoardId}`,
          doc,
          { party: 'boardserver' }
        );

        await new Promise((resolve) => setTimeout(resolve, 400));

        const yTasks = doc.getArray<any>('tasks');
        doc.transact(() => {
          yTasks.push([
            {
              id: selectedFeature.id,
              title: selectedFeature.title,
              description: selectedFeature.description,
              columnId: selectedColumnId,
              order: yTasks.length,
              userStory,
              acceptanceCriteria,
              priority,
              impact,
              effort,
              category: selectedFeature.category || 'UI/UX',
              votes: selectedFeature.votes,
            },
          ]);
        });

        provider.destroy();
        doc.destroy();
      } catch (e) {
        console.warn('Yjs CRDT broadcast warning (non-fatal):', e);
      }
    },
    onSuccess: () => {
      toast.success('Feature approved & moved to Kanban board!');
      setIsApproveOpen(false);
      queryClient.setQueryData(
        ['features', projectId, 'triage'],
        (old: Feature[] | undefined) =>
          old?.filter((f) => f.id !== selectedFeature?.id)
      );
      queryClient.invalidateQueries({ queryKey: ['features', projectId] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error pushing feature to board');
    },
  });

  if (!currentProject) return null;

  const selectedBoard = boards.find((b) => b.id === selectedBoardId);

  return (
    <div className="flex flex-col h-full w-full py-6 gap-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-primary" />
            Feature Triage & Specification
          </h1>
          <p className="text-secondary-foreground mt-1 text-sm">
            Triage incoming community feedback, assign Impact & Effort scores, and generate structured user stories.
          </p>
        </div>

        {/* AI Quota Badge */}
        <div className="flex items-center gap-2 bg-surface p-2 px-3 rounded-lg border border-border">
          <Sparkles className="w-4 h-4 text-primary" />
          <div className="flex flex-col text-right">
            <span className="text-[11px] font-semibold text-foreground uppercase tracking-wide">
              {workspaceSettings?.tier ? `${workspaceSettings.tier} Tier` : 'AI Quota'}
            </span>
            <span className="text-[12px] text-secondary-foreground">
              {workspaceSettings?.aiUsageToday !== undefined
                ? `${workspaceSettings.aiUsageToday} / ${workspaceSettings.dailyLimit} daily stories`
                : 'Daily Quota Active'}
            </span>
          </div>
        </div>
      </div>

      {/* Triage Inbox List */}
      <div className="flex flex-col gap-4">
        {isLoadingFeatures ? (
          <div className="flex justify-center p-12">
            <span className="text-secondary-foreground text-sm">Loading triage requests...</span>
          </div>
        ) : features.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-surface border border-dashed border-border rounded-xl">
            <Check className="w-12 h-12 text-primary mb-3 opacity-60" />
            <h2 className="text-lg font-semibold text-foreground">Inbox Zero</h2>
            <p className="text-secondary-foreground text-[14px] mt-1">
              All community feature requests have been triaged and scheduled.
            </p>
          </div>
        ) : (
          features.map((feature) => (
            <div
              key={feature.id}
              className="p-6 bg-surface border border-border rounded-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 hover:border-border/80 transition-all shadow-sm"
            >
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary-container text-primary border border-primary/20">
                    {feature.category || 'UI/UX'}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-surface-highest text-secondary-foreground flex items-center gap-1">
                    <ThumbsUp className="w-3 h-3" /> {feature.votes} votes
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-[#78350f] border border-amber-200 dark:bg-amber-950/40 dark:text-[#fbbf24] dark:border-amber-500/30">
                    Status: {feature.status}
                  </span>
                  {feature.aiPriorityReason && (
                    <span
                      data-testid="ai-prioritized-badge"
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary-container text-primary border border-primary/20 flex items-center gap-1"
                      title={feature.aiPriorityReason}
                    >
                      <Sparkles className="w-3 h-3 text-primary" />
                      AI Prioritized
                    </span>
                  )}
                </div>

                <h3 className="font-semibold text-lg text-foreground mb-1 leading-snug">
                  {feature.title}
                </h3>

                {feature.description && (
                  <p className="text-secondary-foreground text-[13px] leading-relaxed line-clamp-2">
                    {feature.description}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  data-testid="card-ai-suggest-priority-btn"
                  variant="outline"
                  onClick={() => handleSuggestPriority(feature.id)}
                  className="flex items-center gap-1.5 text-xs bg-surface hover:bg-primary-container"
                >
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  AI Priority
                </Button>
                <Button
                  onClick={() => handleOpenApproveModal(feature)}
                  className="shrink-0 group flex items-center gap-2 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-primary-foreground" />
                  Approve & Generate Story
                  <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Sofia Approve & Generate User Story Modal */}
      <Dialog open={isApproveOpen} onOpenChange={setIsApproveOpen}>
        <DialogContent className="max-w-3xl bg-surface border-border max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-primary-container text-primary flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> AI Story Generator
              </span>
              {cacheStatus && (
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded flex items-center gap-1 ${
                    cacheStatus.cached
                      ? 'bg-emerald-50 text-[#046c4e] border border-emerald-200 dark:bg-emerald-950/40 dark:text-[#4edea3] dark:border-emerald-500/30'
                      : 'bg-primary-container text-primary border border-primary/20'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {cacheStatus.cached
                    ? 'Loaded from Cache (0 Credits Consumed)'
                    : 'Generated by AI (1 Credit Consumed)'}
                </span>
              )}
            </div>
            <DialogTitle className="text-xl font-bold text-foreground">
              Approve & Generate User Story
            </DialogTitle>
            <DialogDescription className="text-secondary-foreground text-sm">
              Review triage parameters, generate structured agile specifications, and promote this request to your Kanban board.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-5 py-4">
            {/* Feature Overview */}
            <div className="p-3 bg-surface-canvas rounded-lg border border-border">
              <p className="text-xs text-secondary-foreground font-mono">Original Requester Idea</p>
              <h4 className="text-[15px] font-semibold text-foreground mt-0.5">{selectedFeature?.title}</h4>
              {selectedFeature?.description && (
                <p className="text-[13px] text-secondary-foreground mt-1">{selectedFeature.description}</p>
              )}
            </div>

            {/* AI Priority Suggestion Trigger (RF14, RNF30, RNF31, RNF32) */}
            <div className="flex items-center justify-between p-3 bg-surface-highest rounded-lg border border-border">
              <div>
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  AI Priority & Triaging Advisor
                </p>
                <p className="text-[12px] text-secondary-foreground">
                  Analyzes feedback demand, category, and specifications to recommend priority & scores.
                </p>
              </div>
              <Button
                data-testid="ai-suggest-priority-btn"
                variant="outline"
                onClick={() => handleSuggestPriority()}
                disabled={isSuggestingPriority}
                className="text-xs shrink-0 flex items-center gap-1.5 bg-surface hover:bg-primary-container"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                {isSuggestingPriority ? 'Analyzing...' : 'AI Suggest Priority'}
              </Button>
            </div>

            {/* AI Recommendation Banner with Explicit Confirmation (RNF30, RNF31, RNF32) */}
            {aiPrioritySuggestion && (
              <div
                data-testid="ai-priority-suggestion-banner"
                className="p-4 rounded-xl border border-primary/30 bg-primary-container/20 flex flex-col gap-3 shadow-xs animate-in fade-in duration-200"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* RNF30 Visual Distinction Badge */}
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary-container text-primary border border-primary/30 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-primary" />
                      Suggested by AI
                    </span>

                    {/* RNF32 Offline Heuristic Fallback Badge */}
                    {aiPrioritySuggestion.source === 'heuristic-fallback' && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-[#78350f] border border-amber-200 dark:bg-amber-950/40 dark:text-[#fbbf24] dark:border-amber-500/30">
                        Offline Heuristic Fallback — Manual Control Active
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] text-muted-foreground font-mono">
                    RNF31: Explicit Confirmation Required
                  </span>
                </div>

                {/* Recommended Priority, Impact, Effort Metrics */}
                <div className="grid grid-cols-3 gap-2 bg-surface/80 p-2.5 rounded-lg border border-border/60 text-center">
                  <div>
                    <p className="text-[11px] text-secondary-foreground uppercase font-semibold">Priority</p>
                    <p className="text-sm font-bold text-foreground mt-0.5">{aiPrioritySuggestion.suggestedPriority}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-secondary-foreground uppercase font-semibold">Impact</p>
                    <p className="text-sm font-bold text-foreground mt-0.5">{aiPrioritySuggestion.suggestedImpact} / 5</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-secondary-foreground uppercase font-semibold">Effort</p>
                    <p className="text-sm font-bold text-foreground mt-0.5">{aiPrioritySuggestion.suggestedEffort} / 5</p>
                  </div>
                </div>

                {/* AI Rationale */}
                <div className="text-xs text-foreground bg-surface/50 p-2.5 rounded border border-border/40 leading-relaxed">
                  <span className="font-semibold text-secondary-foreground mr-1.5">AI Rationale:</span>
                  {aiPrioritySuggestion.rationale}
                </div>

                {/* RNF31 Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                  <Button
                    data-testid="dismiss-ai-priority-btn"
                    variant="ghost"
                    size="sm"
                    onClick={handleDismissAiSuggestion}
                    className="text-xs text-secondary-foreground hover:text-foreground"
                  >
                    Dismiss / Edit Manually
                  </Button>
                  <Button
                    data-testid="apply-ai-priority-btn"
                    size="sm"
                    onClick={handleApplyAiSuggestion}
                    className="text-xs flex items-center gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Apply AI Suggestion
                  </Button>
                </div>
              </div>
            )}

            {/* Subtle Applied AI Prioritization Info */}
            {aiPriorityReason && !aiPrioritySuggestion && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-canvas border border-border text-[12px] text-secondary-foreground">
                <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="font-semibold text-foreground">AI Prioritized:</span>
                <span className="truncate">{aiPriorityReason}</span>
              </div>
            )}

            {/* Triage Matrix Controls: Priority, Impact, Effort */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Priority Select */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-foreground">Priority</label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger className="w-full bg-surface-canvas text-xs h-9">
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent className="bg-surface border-border">
                    <SelectItem value="Critical">Critical</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="Low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Impact Select (1-5) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-foreground">Impact (1–5)</label>
                <Select
                  value={impact.toString()}
                  onValueChange={(val) => setImpact(parseInt(val, 10))}
                >
                  <SelectTrigger className="w-full bg-surface-canvas text-xs h-9">
                    <SelectValue placeholder="Impact" />
                  </SelectTrigger>
                  <SelectContent className="bg-surface border-border">
                    <SelectItem value="1">1 - Minimal Impact</SelectItem>
                    <SelectItem value="2">2 - Low Impact</SelectItem>
                    <SelectItem value="3">3 - Moderate Impact</SelectItem>
                    <SelectItem value="4">4 - High Impact</SelectItem>
                    <SelectItem value="5">5 - Critical Impact</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Effort Select (1-5) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-foreground">Effort (1–5)</label>
                <Select
                  value={effort.toString()}
                  onValueChange={(val) => setEffort(parseInt(val, 10))}
                >
                  <SelectTrigger className="w-full bg-surface-canvas text-xs h-9">
                    <SelectValue placeholder="Effort" />
                  </SelectTrigger>
                  <SelectContent className="bg-surface border-border">
                    <SelectItem value="1">1 - Quick Win (XS)</SelectItem>
                    <SelectItem value="2">2 - Minor Work (S)</SelectItem>
                    <SelectItem value="3">3 - Standard Sprint (M)</SelectItem>
                    <SelectItem value="4">4 - Heavy Lift (L)</SelectItem>
                    <SelectItem value="5">5 - Multi-Sprint Epic (XL)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* AI Story Generation Trigger Button */}
            <div className="flex items-center justify-between p-3 bg-surface-highest rounded-lg border border-border">
              <div>
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-primary" />
                  AI Story & Acceptance Generator
                </p>
                <p className="text-[12px] text-secondary-foreground">
                  Generates persona-based User Story and Markdown Acceptance Criteria checklist.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={handleGenerateStory}
                disabled={isGeneratingStory}
                className="text-xs shrink-0 flex items-center gap-1.5 bg-surface hover:bg-primary-container"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                {isGeneratingStory
                  ? 'Generating...'
                  : userStory
                  ? 'Regenerate Specification'
                  : 'Generate User Story'}
              </Button>
            </div>

            {/* Editable User Story Textarea */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>User Story</span>
                <span className="text-[11px] text-secondary-foreground font-normal">Editable</span>
              </label>
              <Textarea
                value={userStory}
                onChange={(e) => setUserStory(e.target.value)}
                placeholder="Click 'Generate User Story' or type manually: As a [persona], I want [goal] so that [value]..."
                className="w-full min-h-[90px] bg-surface-canvas text-xs leading-relaxed resize-none font-mono"
              />
            </div>

            {/* Editable Acceptance Criteria Textarea */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>Acceptance Criteria</span>
                <span className="text-[11px] text-secondary-foreground font-normal">
                  Markdown Checkboxes (- [ ])
                </span>
              </label>
              <Textarea
                value={acceptanceCriteria}
                onChange={(e) => setAcceptanceCriteria(e.target.value)}
                placeholder="- [ ] Criterion 1&#10;- [ ] Criterion 2..."
                className="w-full min-h-[110px] bg-surface-canvas text-xs leading-relaxed resize-none font-mono"
              />
            </div>

            {/* Destination Selection: Target Board & Column */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-secondary-foreground" />
                  Target Board
                </label>
                <Select
                  value={selectedBoardId}
                  onValueChange={(val) => {
                    setSelectedBoardId(val);
                    const b = boards.find((board) => board.id === val);
                    if (b && b.columns.length > 0) {
                      setSelectedColumnId(b.columns[0].id);
                    }
                  }}
                >
                  <SelectTrigger className="w-full bg-surface-canvas text-xs h-9">
                    <SelectValue placeholder="Select board" />
                  </SelectTrigger>
                  <SelectContent className="bg-surface border-border">
                    {boards.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedBoard && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-foreground">Target Column</label>
                  <Select
                    value={selectedColumnId}
                    onValueChange={setSelectedColumnId}
                  >
                    <SelectTrigger className="w-full bg-surface-canvas text-xs h-9">
                      <SelectValue placeholder="Select column" />
                    </SelectTrigger>
                    <SelectContent className="bg-surface border-border">
                      {selectedBoard.columns.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="border-t border-border pt-4">
            <Button
              variant="ghost"
              onClick={() => setIsApproveOpen(false)}
              className="text-secondary-foreground text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={() => pushMutation.mutate()}
              disabled={
                pushMutation.isPending || !selectedBoardId || !selectedColumnId
              }
              className="text-xs flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              {pushMutation.isPending ? 'Confirming & Moving...' : 'Confirm & Move to Board'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
