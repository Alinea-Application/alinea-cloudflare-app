import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../components/ui/dialog';
import { ThumbsUp, ArrowRight, Check } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import * as Y from 'yjs';
import YPartyKitProvider from 'y-partyserver/provider';

interface Feature {
  id: string;
  title: string;
  description: string;
  status: string;
  votes: number;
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
  
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<Feature | null>(null);
  
  const [selectedBoardId, setSelectedBoardId] = useState<string>('');
  const [selectedColumnId, setSelectedColumnId] = useState<string>('');

  const { data: features = [], isLoading: isLoadingFeatures } = useQuery({
    queryKey: ['features', projectId, 'trending'],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/features?projectId=${projectId}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch features');
      const data = await res.json() as Feature[];
      return data.filter((f) => f.status === 'Trending');
    },
    enabled: !!projectId,
  });

  const { data: boards = [] } = useQuery({
    queryKey: ['boards', projectId],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/boards?projectId=${projectId}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch boards');
      const data = await res.json() as BoardType[];
      if (data.length > 0 && !selectedBoardId) {
        setSelectedBoardId(data[0].id);
        if (data[0].columns.length > 0) setSelectedColumnId(data[0].columns[0].id);
      }
      return data;
    },
    enabled: !!projectId,
  });

  const pushMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFeature || !selectedBoardId || !selectedColumnId) throw new Error('Missing selection');
      
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/features/${selectedFeature.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: 'Planned', columnId: selectedColumnId })
      });

      if (!res.ok) throw new Error("Failed to update feature");

      const doc = new Y.Doc();
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8787';
      const wsHost = apiUrl.replace(/^https?:\/\//, '');

      const provider = new YPartyKitProvider(
        wsHost,
        `board-${selectedBoardId}`,
        doc,
        { party: 'boardserver' }
      );

      await new Promise(resolve => setTimeout(resolve, 500));
      
      const yTasks = doc.getArray<any>('tasks');
      
      doc.transact(() => {
        yTasks.push([{
          id: selectedFeature.id,
          title: selectedFeature.title,
          description: selectedFeature.description,
          columnId: selectedColumnId,
          order: yTasks.length,
        }]);
      });

      provider.destroy();
      doc.destroy();
    },
    onSuccess: () => {
      toast.success("Feature pushed to board!");
      setIsApproveOpen(false);
      queryClient.setQueryData(['features', projectId, 'trending'], (old: Feature[] | undefined) => 
        old?.filter(f => f.id !== selectedFeature?.id)
      );
    },
    onError: (error) => {
      console.error(error);
      toast.error("An error occurred while pushing the feature");
    }
  });

  const handleApproveClick = (feature: Feature) => {
    setSelectedFeature(feature);
    setIsApproveOpen(true);
  };

  const handlePushToBoard = () => {
    pushMutation.mutate();
  };

  if (!currentProject) return null;

  const selectedBoard = boards.find(b => b.id === selectedBoardId);

  return (
    <div className="flex flex-col h-full max-w-5xl mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground">Triage Inbox</h1>
        <p className="text-secondary-foreground mt-1">
          Review incoming feature requests from the community and push them to the backlog.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {isLoadingFeatures ? (
          <div className="flex justify-center p-8">
            <span className="text-secondary-foreground">Loading inbox...</span>
          </div>
        ) : features.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-surface border border-dashed border-border rounded-xl">
            <Check className="w-12 h-12 text-emerald-500 mb-4 opacity-50" />
            <h2 className="text-lg font-medium text-foreground">Inbox Zero</h2>
            <p className="text-secondary-foreground text-[14px]">There are no new feature requests to review.</p>
          </div>
        ) : (
          features.map(feature => (
            <div key={feature.id} className="p-6 bg-surface border border-border rounded-xl flex items-start justify-between hover:shadow-sm transition-shadow">
              <div className="flex-1 pr-8">
                <h3 className="font-semibold text-lg text-foreground flex items-center gap-2">
                  {feature.title}
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary-container text-primary flex items-center gap-1">
                    <ThumbsUp className="w-3 h-3" /> {feature.votes}
                  </span>
                </h3>
                {feature.description && (
                  <p className="text-secondary-foreground mt-2 text-[14px] leading-relaxed">
                    {feature.description}
                  </p>
                )}
              </div>
              <Button 
                onClick={() => handleApproveClick(feature)}
                className="shrink-0 group"
              >
                Approve <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>
          ))
        )}
      </div>

      <Dialog open={isApproveOpen} onOpenChange={setIsApproveOpen}>
        <DialogContent className="bg-surface border-border">
          <DialogHeader>
            <DialogTitle>Approve Feature</DialogTitle>
            <DialogDescription>
              Select a board and column to push this feature into your active workflow.
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex flex-col gap-4 py-4">
            <div className="flex flex-col gap-2">
              <label className="text-[12px] font-semibold text-foreground">Target Board</label>
              <Select 
                value={selectedBoardId} 
                onValueChange={(val) => {
                  setSelectedBoardId(val);
                  const b = boards.find(b => b.id === val);
                  if (b && b.columns.length > 0) setSelectedColumnId(b.columns[0].id);
                }}
              >
                <SelectTrigger className="w-full h-10">
                  <SelectValue placeholder="Select board" />
                </SelectTrigger>
                <SelectContent>
                  {boards.map(b => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {selectedBoard && (
              <div className="flex flex-col gap-2">
                <label className="text-[12px] font-semibold text-foreground">Target Column</label>
                <Select 
                  value={selectedColumnId} 
                  onValueChange={setSelectedColumnId}
                >
                  <SelectTrigger className="w-full h-10">
                    <SelectValue placeholder="Select column" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedBoard.columns.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsApproveOpen(false)}>Cancel</Button>
            <Button onClick={handlePushToBoard} disabled={pushMutation.isPending || !selectedBoardId || !selectedColumnId}>
              {pushMutation.isPending ? 'Pushing...' : 'Push to Board'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
