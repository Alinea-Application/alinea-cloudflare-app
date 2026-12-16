import { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { authClient } from '../lib/auth-client';
import { notificationRequest } from '../components/notifications/api';
import { FeatureCard } from '../components/features/FeatureCard';
import { FeatureRequestModal } from '../components/features/FeatureRequestModal';
import {
  Flame,
  Activity,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Plus,
  Search,
  Filter,
  Tag,
  ThumbsUp,
  X,
  Sparkles,
} from 'lucide-react';
import { useProjectStore } from '../store/projectStore';
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from 'sonner';

interface Feature {
  id: string;
  title: string;
  description: string;
  status: string;
  votes: number;
  category?: string;
  priority?: string;
  tags?: string;
  aiPriorityReason?: string | null;
}

const CATEGORIES = [
  'All',
  'UI/UX',
  'Integration',
  'Reporting',
  'Security',
  'Performance',
  'Mobile',
] as const;

export default function Features() {
  const { currentProject } = useProjectStore();
  const projectId = currentProject?.id;
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id;
  const [params, setParams] = useSearchParams();
  const focusedId = params.get("feature");

  const [activeTab, setActiveTab] = useState('Under Review');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const queryClient = useQueryClient();
  const apiUrl = import.meta.env.VITE_API_URL || '';
  const followingKey = ["notification-following", projectId, userId];
  const following = useQuery<{ following: string[] }>({
    queryKey: followingKey,
    queryFn: () => notificationRequest(projectId!, "/following"),
    enabled: !!projectId && !!userId,
  });
  const followMutation = useMutation({
    mutationFn: ({ id, follow }: { id: string; follow: boolean }) => notificationRequest(projectId!, "/following/" + encodeURIComponent(id), follow ? "PUT" : "DELETE"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: followingKey }),
    onError: (error) => toast.error(error.message),
  });
  const clearFocus = () => setParams((previous) => { const next = new URLSearchParams(previous); next.delete("feature"); return next; });

  // Close search overlay on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const { data: features = [], isLoading } = useQuery<Feature[]>({
    queryKey: ['features', projectId],
    queryFn: async () => {
      const res = await fetch(`${apiUrl}/api/features?projectId=${projectId}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch features');
      return res.json();
    },
    enabled: !!projectId,
  });

  const voteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${apiUrl}/api/features/${id}/vote`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to vote');
      }
      return res.json();
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['features', projectId], (old: Feature[] | undefined) =>
        old?.map((f) => (f.id === variables ? { ...f, votes: data.newVotes } : f))
      );
      toast.success(
        data.weight > 1
          ? `Vote registered with ${data.weight}x tier weight!`
          : 'Vote registered!'
      );
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to register vote');
    },
  });

  const handleVote = (id: string) => {
    voteMutation.mutate(id);
  };

  const createMutation = useMutation({
    mutationFn: async ({
      title,
      description,
      category,
      tags,
    }: {
      title: string;
      description: string;
      category: string;
      tags: string;
    }) => {
      const res = await fetch(`${apiUrl}/api/features`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title, description, projectId, category, tags }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create feature request');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['features', projectId] });
      toast.success('Feature request submitted to triage inbox!');
      setIsModalOpen(false);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to create feature request');
    },
  });

  const handleCreate = (
    title: string,
    description: string,
    category: string,
    tags: string
  ) => {
    createMutation.mutate({ title, description, category, tags });
  };

  // Canonical tab order matching the Kanban board workflow 1:1
  const tabs = [
    {
      name: 'Under Review',
      icon: Activity,
      count: features.filter((f) => f.status === 'Under Review' || f.status === 'triage' || f.status === 'Trending').length,
    },
    {
      name: 'Planned',
      icon: Calendar,
      count: features.filter((f) => f.status === 'Planned' || f.status === 'Backlog' || f.status === 'planned' || f.status === 'unprocessed' || f.status === 'To Do' || f.status === 'todo').length,
    },
    {
      name: 'In Progress',
      icon: Flame,
      count: features.filter((f) => f.status === 'In Progress' || f.status === 'in_progress').length,
    },
    {
      name: 'In Review',
      icon: CheckSquare,
      count: features.filter((f) => f.status === 'In Review' || f.status === 'in_review').length,
    },
    {
      name: 'Released',
      icon: CheckCircle2,
      count: features.filter((f) => f.status === 'Released' || f.status === 'done' || f.status === 'Done').length,
    },
  ];

  // Dynamic tags derived from current project tasks
  const dynamicTags = useMemo(() => {
    const set = new Set<string>();
    features.forEach((f) => {
      if (f.tags) {
        f.tags.split(',').forEach((t) => {
          const clean = t.trim();
          if (clean) set.add(clean);
        });
      }
    });
    return Array.from(set);
  }, [features]);

  // Multi-dimensional filtering: Status Tab + Category + GitHub-Style Qualifier Search
  const filteredFeatures = useMemo(() => {
    const qRaw = searchQuery.trim();
    const tagQualifiers: string[] = [];
    let statusQualifier = '';
    let categoryQualifier = '';
    let votesOp: string | null = null;
    let votesVal: number | null = null;

    const cleanQuery = qRaw
      .replace(/(?:tags?):([\w,-]+)/gi, (_, val) => {
        tagQualifiers.push(...val.split(',').map((t: string) => t.trim().toLowerCase()).filter(Boolean));
        return '';
      })
      .replace(/(?:status|is):([\w\s-]+)/gi, (_, val) => {
        statusQualifier = val.trim().toLowerCase();
        return '';
      })
      .replace(/category:([\w/-]+)/gi, (_, val) => {
        categoryQualifier = val.trim().toLowerCase();
        return '';
      })
      .replace(/votes:([><]=?|=?)(\d+)/gi, (_, op, val) => {
        votesOp = op || '=';
        votesVal = parseInt(val, 10);
        return '';
      })
      .trim()
      .toLowerCase();

    return features.filter((f) => {
      // 1. Status Filter: Tab or status: / is: qualifier
      let matchesStatus = true;
      if (statusQualifier) {
        matchesStatus = !!f.status && f.status.toLowerCase().includes(statusQualifier.replace(/[-_]/g, ' '));
      } else if (activeTab === 'Under Review') {
        matchesStatus = f.status === 'Under Review' || f.status === 'triage' || f.status === 'Trending';
      } else if (activeTab === 'Planned') {
        matchesStatus = f.status === 'Planned' || f.status === 'Backlog' || f.status === 'planned' || f.status === 'unprocessed' || f.status === 'To Do' || f.status === 'todo';
      } else if (activeTab === 'In Progress') {
        matchesStatus = f.status === 'In Progress' || f.status === 'in_progress';
      } else if (activeTab === 'In Review') {
        matchesStatus = f.status === 'In Review' || f.status === 'in_review';
      } else if (activeTab === 'Released') {
        matchesStatus = f.status === 'Released' || f.status === 'done' || f.status === 'Done';
      } else {
        matchesStatus = f.status === activeTab;
      }

      // 2. Category Filter: Select Dropdown or category: qualifier
      let matchesCategory = true;
      if (categoryQualifier) {
        matchesCategory = !!f.category && f.category.toLowerCase().includes(categoryQualifier);
      } else if (selectedCategory !== 'All') {
        matchesCategory = (f.category || 'UI/UX') === selectedCategory;
      }

      // 3. Tag Qualifiers: tags: or tag: qualifier
      let matchesTags = true;
      if (tagQualifiers.length > 0) {
        if (!f.tags) {
          matchesTags = false;
        } else {
          const fTags = f.tags.toLowerCase().split(',').map((t) => t.trim());
          matchesTags = tagQualifiers.some((tq) => fTags.some((ft) => ft.includes(tq)));
        }
      }

      // 4. Votes Qualifier: votes:>X or votes:<X
      let matchesVotes = true;
      if (votesVal !== null) {
        const v = f.votes || 0;
        if (votesOp === '>') matchesVotes = v > votesVal;
        else if (votesOp === '>=') matchesVotes = v >= votesVal;
        else if (votesOp === '<') matchesVotes = v < votesVal;
        else if (votesOp === '<=') matchesVotes = v <= votesVal;
        else matchesVotes = v === votesVal;
      }

      // 5. Residual text search (SQL-like substring matching on title, description, tags)
      const matchesSearch =
        !cleanQuery ||
        f.title.toLowerCase().includes(cleanQuery) ||
        (f.description && f.description.toLowerCase().includes(cleanQuery)) ||
        (f.tags && f.tags.toLowerCase().includes(cleanQuery));

      return matchesStatus && matchesCategory && matchesTags && matchesVotes && matchesSearch;
    });
  }, [features, activeTab, selectedCategory, searchQuery]);

  const visibleFeatures = focusedId ? features.filter(feature => feature.id === focusedId) : filteredFeatures;

  // Insert or chain filter token into search input
  const applyFilterToken = (token: string) => {
    setSearchQuery((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return `${token} `;
      return `${trimmed} ${token} `;
    });
    setIsSearchFocused(false);
  };

  return (
    <div className="flex flex-col gap-6 w-full h-full">
      {/* Header Section */}
      <div className="flex items-center justify-between">
        <div className="flex gap-4 border-b border-border w-full">
          <Button
            variant="ghost"
            className="px-4 py-3 h-auto font-semibold text-primary border-b-2 border-primary rounded-none hover:bg-transparent hover:text-primary"
          >
            Feedback Board
          </Button>
        </div>
      </div>

      {/* Filter and Tab Section (The Schematic Bar) */}
      <div className="flex flex-col gap-4 bg-surface p-4 rounded-xl border border-border shadow-sm">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          {/* Status Tabs with In Review included and 1:1 order */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full lg:w-auto overflow-x-auto">
            <TabsList className="bg-surface-highest p-1 h-auto rounded-lg flex">
              {tabs.map((tab) => (
                <TabsTrigger
                  key={tab.name}
                  value={tab.name}
                  className="flex items-center gap-2 px-4 py-1.5 rounded-md text-[13px] font-medium shrink-0 data-[state=active]:bg-surface data-[state=active]:text-primary data-[state=active]:shadow-sm whitespace-nowrap"
                >
                  <tab.icon className={`w-4 h-4 ${activeTab === tab.name ? 'text-primary' : ''}`} />
                  {tab.name}
                  <span
                    className={`ml-1 px-1.5 py-0.5 rounded-full text-[11px] ${
                      activeTab === tab.name
                        ? 'bg-primary-container text-primary font-bold'
                        : 'bg-surface-canvas text-secondary-foreground'
                    }`}
                  >
                    {tab.count}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {/* Action Button */}
          <Button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 font-medium text-[13px] shadow-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Request Feature
          </Button>
        </div>

        {/* Search & Category Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-border">
          {/* GitHub-Style Interactive Search Input with Overlay */}
          <div ref={searchContainerRef} className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
            <Input
              type="text"
              placeholder="Search features or filter: is:in_review tag:security category:UI/UX votes:>2"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-8 bg-surface-canvas text-[13px] h-9 w-full font-mono"
            />
            {searchQuery && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            )}

            {/* GitHub-Style Autocomplete Overlay */}
            {isSearchFocused && (
              <div className="absolute top-full left-0 right-0 mt-1.5 bg-surface border border-border rounded-xl shadow-xl z-50 p-2 max-h-72 overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold px-2 py-1">
                  Filter suggestions (Click to chain)
                </div>

                {/* Status Qualifiers */}
                <div className="py-1">
                  <div className="text-[11px] font-semibold text-secondary-foreground px-2 py-0.5">Status</div>
                  <div className="flex flex-wrap gap-1 px-1">
                    {['under_review', 'planned', 'in_progress', 'in_review', 'released'].map((s) => (
                      <Button
                        key={s}
                        variant="outline"
                        size="sm"
                        onClick={() => applyFilterToken(`is:${s}`)}
                        className="h-auto text-xs px-2 py-1 rounded-md bg-surface-canvas hover:bg-surface-highest text-foreground border border-border/70 font-mono transition-colors text-left font-normal"
                      >
                        is:{s}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Category Qualifiers */}
                <div className="py-1 border-t border-border/50">
                  <div className="text-[11px] font-semibold text-secondary-foreground px-2 py-0.5">Category</div>
                  <div className="flex flex-wrap gap-1 px-1">
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <Button
                        key={c}
                        variant="outline"
                        size="sm"
                        onClick={() => applyFilterToken(`category:${c}`)}
                        className="h-auto text-xs px-2 py-1 rounded-md bg-surface-canvas hover:bg-surface-highest text-foreground border border-border/70 font-mono transition-colors text-left font-normal"
                      >
                        category:{c}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Dynamic Tags Qualifiers */}
                {dynamicTags.length > 0 && (
                  <div className="py-1 border-t border-border/50">
                    <div className="text-[11px] font-semibold text-secondary-foreground px-2 py-0.5 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-primary" />
                      <span>Workspace Tags</span>
                    </div>
                    <div className="flex flex-wrap gap-1 px-1">
                      {dynamicTags.slice(0, 8).map((t) => (
                        <Button
                          key={t}
                          variant="outline"
                          size="sm"
                          onClick={() => applyFilterToken(`tag:${t}`)}
                          className="h-auto text-xs px-2 py-1 rounded-md bg-surface-canvas hover:bg-surface-highest text-foreground border border-border/70 font-mono transition-colors text-left font-normal"
                        >
                          tag:{t}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Votes Qualifiers */}
                <div className="py-1 border-t border-border/50">
                  <div className="text-[11px] font-semibold text-secondary-foreground px-2 py-0.5 flex items-center gap-1">
                    <ThumbsUp className="w-3 h-3 text-primary" />
                    <span>Votes</span>
                  </div>
                  <div className="flex flex-wrap gap-1 px-1">
                    {['votes:>2', 'votes:>5', 'votes:>10'].map((v) => (
                      <Button
                        key={v}
                        variant="outline"
                        size="sm"
                        onClick={() => applyFilterToken(v)}
                        className="h-auto text-xs px-2 py-1 rounded-md bg-surface-canvas hover:bg-surface-highest text-foreground border border-border/70 font-mono transition-colors text-left font-normal"
                      >
                        {v}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Category Filter Select */}
          <div className="flex items-center gap-2 min-w-[200px]">
            <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className="w-full bg-surface-canvas text-[13px] h-9">
                <SelectValue placeholder="Category: All" />
              </SelectTrigger>
              <SelectContent className="bg-surface border-border">
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Counter Info */}
        <div className="flex flex-wrap items-center justify-between pt-2 border-t border-border/50 text-[12px] gap-2">
          <p className="text-secondary-foreground uppercase tracking-wider font-semibold">
            Showing {visibleFeatures.length} of {features.length} Community Requests
          </p>
        </div>
      </div>

      {focusedId && <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-secondary-foreground">Feature opened from notifications</p>
        <Button size="sm" variant="outline" onClick={clearFocus}>Show all features</Button>
      </div>}
      {following.isError && <p role="alert" className="text-xs text-destructive">Unable to load followed features.</p>}

      {/* Feature Cards List */}
      <div className="flex flex-col gap-3">
        {isLoading ? (
          <div className="flex justify-center p-12">
            <span className="text-secondary-foreground text-sm">Loading community requests...</span>
          </div>
        ) : visibleFeatures.length > 0 ? (
          visibleFeatures.map((feature) => (
            <div key={feature.id} className="relative group/feature-card">
              <FeatureCard
                id={feature.id}
                title={feature.title}
                description={feature.description}
                votes={feature.votes}
                status={feature.status}
                category={feature.category}
                priority={feature.priority}
                tags={feature.tags}
                onVote={handleVote}
              />
              <div className="flex justify-end mt-1">
                <Button size="sm" variant="outline" disabled={!following.data || followMutation.isPending}
                  onClick={() => followMutation.mutate({ id: feature.id, follow: !following.data?.following.includes(feature.id) })}>
                  {following.data?.following.includes(feature.id) ? "Unfollow" : "Follow"}
                </Button>
              </div>
              {feature.aiPriorityReason && (
                <div
                  data-testid="ai-prioritized-badge"
                  title={`AI Prioritized: ${feature.aiPriorityReason}`}
                  className="absolute top-3.5 right-3.5 sm:top-4 sm:right-36 flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary-container text-primary border border-primary/30 shadow-xs pointer-events-auto"
                >
                  <Sparkles className="w-3 h-3 text-primary" />
                  <span>AI Prioritized</span>
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="flex flex-col items-center justify-center py-16 bg-surface border border-dashed border-border rounded-xl">
            <p className="text-foreground font-medium text-[15px]">No feature requests found</p>
            <p className="text-secondary-foreground text-[13px] mt-1">
              {focusedId ? 'This feature is no longer available.' : searchQuery || selectedCategory !== 'All'
                ? 'Try clearing your search or category filter.'
                : `There are currently no requests in the "${activeTab}" state.`}
            </p>
            {(searchQuery || selectedCategory !== 'All') && (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="mt-4 text-[13px]"
              >
                Reset Filters
              </Button>
            )}
          </div>
        )}
      </div>

      {isModalOpen && (
        <FeatureRequestModal
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleCreate}
          onVoteExisting={handleVote}
          projectId={projectId}
        />
      )}
    </div>
  );
}
