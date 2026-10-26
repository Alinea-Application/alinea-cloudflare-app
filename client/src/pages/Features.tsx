import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FeatureCard } from '../components/features/FeatureCard';
import { FeatureRequestModal } from '../components/features/FeatureRequestModal';
import { Flame, Activity, Calendar, CheckCircle2, Plus, Search, Filter } from 'lucide-react';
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

  const [activeTab, setActiveTab] = useState('Under Review');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const queryClient = useQueryClient();

  const apiUrl = import.meta.env.VITE_API_URL || '';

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

  const tabs = [
    {
      name: 'Under Review',
      icon: Activity,
      count: features.filter((f) => f.status === 'Under Review' || f.status === 'triage' || f.status === 'Trending').length,
    },
    { name: 'Planned', icon: Calendar, count: features.filter((f) => f.status === 'Planned').length },
    {
      name: 'In Progress',
      icon: Flame,
      count: features.filter((f) => f.status === 'In Progress' || f.status === 'in_progress').length,
    },
    {
      name: 'Released',
      icon: CheckCircle2,
      count: features.filter((f) => f.status === 'Released' || f.status === 'done').length,
    },
  ];

  // Multi-dimensional filtering: Status Tab + Category + GitHub-Style Qualifier Search
  const filteredFeatures = useMemo(() => {
    // Parse GitHub-style qualifiers: tags:tag1,tag2 / tag:tag1, status:planned / is:planned, category:ui
    const qRaw = searchQuery.trim();
    const tagQualifiers: string[] = [];
    let statusQualifier: string = '';
    let categoryQualifier: string = '';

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
      .trim()
      .toLowerCase();

    return features.filter((f) => {
      // 1. Status Filter: Tab or status: qualifier
      let matchesStatus = true;
      if (statusQualifier) {
        matchesStatus = !!f.status && f.status.toLowerCase().includes(statusQualifier.replace(/[-_]/g, ' '));
      } else if (activeTab === 'Under Review') {
        matchesStatus = f.status === 'Under Review' || f.status === 'triage' || f.status === 'Trending';
      } else if (activeTab === 'In Progress') {
        matchesStatus = f.status === 'In Progress' || f.status === 'in_progress';
      } else if (activeTab === 'Released') {
        matchesStatus = f.status === 'Released' || f.status === 'done';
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

      // 3. Tag Qualifiers: tags: qualifier
      let matchesTags = true;
      if (tagQualifiers.length > 0) {
        if (!f.tags) {
          matchesTags = false;
        } else {
          const fTags = f.tags.toLowerCase().split(',').map((t) => t.trim());
          matchesTags = tagQualifiers.some((tq) => fTags.some((ft) => ft.includes(tq)));
        }
      }

      // 4. Residual text search
      const matchesSearch =
        !cleanQuery ||
        f.title.toLowerCase().includes(cleanQuery) ||
        (f.description && f.description.toLowerCase().includes(cleanQuery)) ||
        (f.tags && f.tags.toLowerCase().includes(cleanQuery));

      return matchesStatus && matchesCategory && matchesTags && matchesSearch;
    });
  }, [features, activeTab, selectedCategory, searchQuery]);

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
          {/* Status Tabs */}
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
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search features, or filter by tags:ui status:planned category:security..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-surface-canvas text-[13px] h-9 w-full"
            />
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
            Showing {filteredFeatures.length} of {features.length} Community Requests
          </p>
        </div>
      </div>

      {/* Feature Cards List */}
      <div className="flex flex-col gap-3">
        {isLoading ? (
          <div className="flex justify-center p-12">
            <span className="text-secondary-foreground text-sm">Loading community requests...</span>
          </div>
        ) : filteredFeatures.length > 0 ? (
          filteredFeatures.map((feature) => (
            <FeatureCard
              key={feature.id}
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
          ))
        ) : (
          <div className="flex flex-col items-center justify-center py-16 bg-surface border border-dashed border-border rounded-xl">
            <p className="text-foreground font-medium text-[15px]">No feature requests found</p>
            <p className="text-secondary-foreground text-[13px] mt-1">
              {searchQuery || selectedCategory !== 'All'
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
