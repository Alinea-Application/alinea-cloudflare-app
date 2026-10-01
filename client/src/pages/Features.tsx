import { useEffect, useState } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { FeatureCard } from '../components/features/FeatureCard';
import { FeatureRequestModal } from '../components/features/FeatureRequestModal';
import { authClient } from '../lib/auth-client';
import { Flame, Activity, Calendar, CheckCircle2, Plus } from 'lucide-react';

interface Feature {
  id: string;
  title: string;
  description: string;
  status: string;
  votes: number;
}

export default function Features() {
  const [features, setFeatures] = useState<Feature[]>([]);
  const [activeTab, setActiveTab] = useState('Trending');
  
  const { data: session } = authClient.useSession();
  
  useEffect(() => {
    fetchFeatures();
  }, []);

  const fetchFeatures = async () => {
    try {
      const res = await fetch('/api/features');
      if (res.ok) {
        const data = await res.json();
        setFeatures(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleVote = async (id: string) => {
    try {
      const res = await fetch(`/api/features/${id}/vote`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setFeatures(prev => prev.map(f => f.id === id ? { ...f, votes: data.newVotes } : f));
      }
    } catch (e) {
      console.error(e);
    }
  };
  
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleCreate = async (title: string, description: string) => {
    try {
      const res = await fetch('/api/features', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description })
      });
      if (res.ok) {
        fetchFeatures();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const tabs = [
    { name: 'Trending', icon: Flame, count: features.filter(f => f.status === 'Trending').length },
    { name: 'Under Review', icon: Activity, count: features.filter(f => f.status === 'Under Review').length },
    { name: 'Planned', icon: Calendar, count: features.filter(f => f.status === 'Planned').length },
    { name: 'Released', icon: CheckCircle2, count: features.filter(f => f.status === 'Released').length },
  ];

  const filteredFeatures = features.filter(f => f.status === activeTab);

  return (
    <AppShell>
      <div className="flex flex-col gap-6 w-full max-w-5xl mx-auto">
        
        {/* Header Section */}
        <div className="flex items-center justify-between">
          <div className="flex gap-4 border-b border-border w-full">
            <button className="px-4 py-3 font-semibold text-primary border-b-2 border-primary text-[15px]">
              Feedback Board
            </button>
            <button className="px-4 py-3 font-medium text-secondary-foreground hover:text-foreground text-[15px]">
              Roadmap
            </button>
            <button className="px-4 py-3 font-medium text-secondary-foreground hover:text-foreground text-[15px]">
              Changelog
            </button>
          </div>
        </div>

        {/* Filter and Tab Section (The Schematic Bar) */}
        <div className="flex flex-col gap-4 bg-surface p-4 rounded-xl border border-border shadow-sm">
          <div className="flex items-center justify-between">
            {/* Tabs */}
            <div className="flex items-center gap-1 bg-surface-highest p-1 rounded-lg">
              {tabs.map(tab => (
                <button
                  key={tab.name}
                  onClick={() => setActiveTab(tab.name)}
                  className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
                    activeTab === tab.name 
                      ? 'bg-surface text-primary shadow-sm' 
                      : 'text-secondary-foreground hover:text-foreground'
                  }`}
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
                </button>
              ))}
            </div>

            {/* Action Button */}
            <button 
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg font-medium text-[13px] hover:bg-primary/90 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Request Feature
            </button>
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
          {filteredFeatures.map(feature => (
            <FeatureCard 
              key={feature.id}
              id={feature.id}
              title={feature.title}
              description={feature.description}
              votes={feature.votes}
              status={feature.status}
              onVote={handleVote}
            />
          ))}
          
          {filteredFeatures.length === 0 && (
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
    </AppShell>
  );
}
