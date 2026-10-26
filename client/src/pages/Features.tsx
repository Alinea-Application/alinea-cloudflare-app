import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FeatureCard } from '../components/features/FeatureCard';
import { FeatureRequestModal } from '../components/features/FeatureRequestModal';
import { authClient } from '../lib/auth-client';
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

  const [activeTab, setActiveTab] = useState('Trending');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: session } = authClient.useSession();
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
    { name: 'Trending', icon: Flame, count: features.filter((f) => f.status === 'Trending').length },
    {
      name: 'Under Review',
      icon: Activity,
      count: features.filter((f) => f.status === 'Under Review').length,
    },
    { name: 'Planned', icon: Calendar, count: features.filter((f) => f.status === 'Planned').length },
    {
      name: 'Released',
      icon: CheckCircle2,
      count: features.filter((f) => f.status === 'Released').length,
    },
  ];

  // Multi-dimensional filtering: Status Tab + Category + Search Input
  const filteredFeatures = useMemo(() => {
    return features.filter((f) => {
      const matchesStatus = f.status === activeTab;
      const matchesCategory =
        selectedCategory === 'All' || (f.category || 'UI/UX') === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        f.title.toLowerCase().includes(q) ||
        (f.description && f.description.toLowerCase().includes(q)) ||
        (f.tags && f.tags.toLowerCase().includes(q));

      return matchesStatus && matchesCategory && matchesSearch;
    });
  }, [features, activeTab, selectedCategory, searchQuery]);

  const userRole = (session?.user as any)?.role || 'customer';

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
              placeholder="Search feature title, description, or tags..."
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

        {/* Counter & Quota / Multiplier Info */}
        <div className="flex flex-wrap items-center justify-between pt-2 border-t border-border/50 text-[12px] gap-2">
          <p className="text-secondary-foreground uppercase tracking-wider font-semibold">
            Showing {filteredFeatures.length} of {features.length} Community Requests
          </p>
          <p className="text-primary bg-primary-container px-3 py-1 rounded-full font-medium">
            Active Tier Multiplier: {userRole === 'enterprise' ? '5x (Enterprise)' : '1x (Standard)'}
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
