import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FeatureCard } from '../components/features/FeatureCard';
import { FeatureRequestModal } from '../components/features/FeatureRequestModal';
import { authClient } from '../lib/auth-client';
import { Flame, Activity, Calendar, CheckCircle2, Plus } from 'lucide-react';
import { useProjectStore } from '../store/projectStore';
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { toast } from 'sonner';

interface Feature {
  id: string;
  title: string;
  description: string;
  status: string;
  votes: number;
}

export default function Features() {
  const { currentProject } = useProjectStore();
  const projectId = currentProject?.id;
  
  const [activeTab, setActiveTab] = useState('Trending');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const queryClient = useQueryClient();
  
  const { data: session } = authClient.useSession();
  
  const { data: features = [], isLoading } = useQuery({
    queryKey: ['features', projectId],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/features?projectId=${projectId}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch features');
      return res.json() as Promise<Feature[]>;
    },
    enabled: !!projectId,
  });

  const voteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/features/${id}/vote`, { method: 'POST', credentials: 'include' });
      if (!res.ok) throw new Error('Failed to vote');
      return res.json();
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['features', projectId], (old: Feature[] | undefined) => 
        old?.map(f => f.id === variables ? { ...f, votes: data.newVotes } : f)
      );
    },
    onError: () => {
      toast.error('Failed to register vote');
    }
  });

  const handleVote = (id: string) => {
    voteMutation.mutate(id);
  };

  const createMutation = useMutation({
    mutationFn: async ({ title, description }: { title: string, description: string }) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/features`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title, description, projectId })
      });
      if (!res.ok) throw new Error('Failed to create feature');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['features', projectId] });
      toast.success('Feature requested successfully');
      setIsModalOpen(false);
    },
    onError: () => {
      toast.error('Failed to create feature request');
    }
  });

  const handleCreate = (title: string, description: string) => {
    createMutation.mutate({ title, description });
  };

  const tabs = [
    { name: 'Trending', icon: Flame, count: features.filter(f => f.status === 'Trending').length },
    { name: 'Under Review', icon: Activity, count: features.filter(f => f.status === 'Under Review').length },
    { name: 'Planned', icon: Calendar, count: features.filter(f => f.status === 'Planned').length },
    { name: 'Released', icon: CheckCircle2, count: features.filter(f => f.status === 'Released').length },
  ];

  const filteredFeatures = features.filter(f => f.status === activeTab);

  return (
    <div className="flex flex-col gap-6 w-full w-full h-full">
      
      {/* Header Section */}
      <div className="flex items-center justify-between">
        <div className="flex gap-4 border-b border-border w-full">
          <Button variant="ghost" className="px-4 py-3 h-auto font-semibold text-primary border-b-2 border-primary rounded-none hover:bg-transparent hover:text-primary">
            Feedback Board
          </Button>
          <Button variant="ghost" className="px-4 py-3 h-auto font-medium text-secondary-foreground hover:text-foreground hover:bg-transparent rounded-none">
            Roadmap
          </Button>
          <Button variant="ghost" className="px-4 py-3 h-auto font-medium text-secondary-foreground hover:text-foreground hover:bg-transparent rounded-none">
            Changelog
          </Button>
        </div>
      </div>

      {/* Filter and Tab Section (The Schematic Bar) */}
      <div className="flex flex-col gap-4 bg-surface p-4 rounded-xl border border-border shadow-sm overflow-x-auto">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          {/* Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full sm:w-auto overflow-x-auto">
            <TabsList className="bg-surface-highest p-1 h-auto rounded-lg flex">
              {tabs.map(tab => (
                <TabsTrigger 
                  key={tab.name}
                  value={tab.name}
                  className="flex items-center gap-2 px-4 py-1.5 rounded-md text-[13px] font-medium shrink-0 data-[state=active]:bg-surface data-[state=active]:text-primary data-[state=active]:shadow-sm whitespace-nowrap"
                >
                  <tab.icon className={`w-4 h-4 ${activeTab === tab.name ? 'text-primary' : ''}`} />
                  {tab.name}
                  <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[11px] ${
                    activeTab === tab.name 
                      ? 'bg-primary-container text-primary font-bold' 
                      : 'bg-surface-canvas text-secondary-foreground'
                  }`}>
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
        
        <div className="flex items-center justify-between pt-3 border-t border-border mt-1">
          <p className="text-[12px] text-secondary-foreground uppercase tracking-wider font-semibold">
            Showing {filteredFeatures.length} Community Requests
          </p>
          <p className="text-[12px] text-primary bg-primary-container px-3 py-1 rounded-full font-medium">
            Your Available Votes: {(session?.user as any)?.role === 'enterprise' ? 'Unlimited (Enterprise 5x Multiplier)' : '5 Remaining'}
          </p>
        </div>
      </div>

      {/* Feature List */}
      <div className="flex flex-col gap-4">
        {isLoading ? (
          <div className="flex justify-center p-8">
            <span className="text-secondary-foreground">Loading features...</span>
          </div>
        ) : (
          filteredFeatures.map(feature => (
            <FeatureCard 
              key={feature.id}
              id={feature.id}
              title={feature.title}
              description={feature.description}
              votes={feature.votes}
              status={feature.status}
              onVote={handleVote}
            />
          ))
        )}
        
        {!isLoading && filteredFeatures.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 bg-surface-highest rounded-xl border border-dashed border-border">
            <p className="text-secondary-foreground text-[14px]">No requests found in {activeTab}</p>
          </div>
        )}
      </div>
      
      {isModalOpen && (
        <FeatureRequestModal 
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleCreate}
          onVoteExisting={handleVote}
        />
      )}
    </div>
  );
}
