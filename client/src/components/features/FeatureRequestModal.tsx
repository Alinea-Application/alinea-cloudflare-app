import { useState, useEffect } from 'react';
import { Sparkles, ThumbsUp, Search, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { authClient } from '../../lib/auth-client';
import { useProjectStore } from '../../store/projectStore';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const CATEGORY_OPTIONS = [
  'UI/UX',
  'Integration',
  'Reporting',
  'Security',
  'Performance',
  'Mobile',
] as const;

interface DuplicateFeature {
  id: string;
  title: string;
  description?: string;
  votes: number;
  status: string;
  category?: string;
}

interface FeatureRequestModalProps {
  onClose: () => void;
  onSubmit: (title: string, description: string, category: string, tags: string) => void;
  onVoteExisting: (id: string) => void;
  projectId?: string;
}

export function FeatureRequestModal({
  onClose,
  onSubmit,
  onVoteExisting,
  projectId: propProjectId,
}: FeatureRequestModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('UI/UX');
  const [tags, setTags] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const { currentProject } = useProjectStore();
  const activeProjectId = propProjectId || currentProject?.id;
  const { data: session } = authClient.useSession();

  // Debounce search input by 200ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(title.trim());
    }, 200);
    return () => clearTimeout(handler);
  }, [title]);

  // Real-time 0-Neuron Lexical Duplicate Check against D1 SQLite
  const { data: duplicateMatches = [], isLoading: isSearching } = useQuery<DuplicateFeature[]>({
    queryKey: ['features', 'search', activeProjectId, debouncedQuery],
    queryFn: async () => {
      if (!activeProjectId || debouncedQuery.length < 2) return [];
      const apiUrl = import.meta.env.VITE_API_URL || '';
      const res = await fetch(
        `${apiUrl}/api/features/search?projectId=${activeProjectId}&q=${encodeURIComponent(debouncedQuery)}`,
        { credentials: 'include' }
      );
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!activeProjectId && debouncedQuery.length >= 2,
  });

  const handleSubmit = () => {
    if (!title.trim() || !description.trim()) return;
    onSubmit(title.trim(), description.trim(), category, tags.trim());
    onClose();
  };

  const userRole = (session?.user as any)?.role || 'customer';
  const isEnterprise = userRole === 'enterprise';

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-5xl p-0 overflow-hidden border-border bg-transparent shadow-xl rounded-2xl flex flex-col md:flex-row max-h-[90vh]">
        {/* Hidden accessibility title & description for Radix Dialog */}
        <div className="sr-only">
          <DialogTitle>Submit Feature Request</DialogTitle>
          <DialogDescription>
            Submit a new community feature request with automatic duplicate detection.
          </DialogDescription>
        </div>

        {/* Left Side: Form */}
        <div className="flex-1 p-8 flex flex-col border-r border-border bg-surface overflow-y-auto">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                <Sparkles className="w-6 h-6 text-primary" />
                What feature would make your life easier?
              </h2>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-[12px] font-medium text-primary bg-primary-container px-2 py-0.5 rounded-full">
                  {isEnterprise ? 'Enterprise Tier (5x Vote Multiplier)' : 'Standard Tier'}
                </span>
                <span className="text-[12px] text-secondary-foreground">
                  Requester: {session?.user?.name || 'Lucas'} • Real-time Lexical Duplicate Engine active
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-5 flex-1">
            {/* Feature Title Input */}
            <div className="flex flex-col gap-2">
              <label className="text-[14px] font-semibold text-foreground">
                Feature Title <span className="text-accent-danger">*</span>
              </label>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Automated Slack webhook alerts for sprint updates"
                className="w-full bg-surface-canvas text-[14px]"
              />
            </div>

            {/* Category Select & Tags Input in Two Columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-[14px] font-semibold text-foreground">
                  Category <span className="text-accent-danger">*</span>
                </label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="w-full bg-surface-canvas text-[14px] h-10">
                    <SelectValue placeholder="Select Category" />
                  </SelectTrigger>
                  <SelectContent className="bg-surface border-border">
                    {CATEGORY_OPTIONS.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-[14px] font-semibold text-foreground">
                  Tags <span className="text-secondary-foreground text-xs font-normal">(optional)</span>
                </label>
                <Input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="e.g. slack, notifications, alerts"
                  className="w-full bg-surface-canvas text-[14px]"
                />
              </div>
            </div>

            {/* Description Textarea */}
            <div className="flex flex-col gap-2 flex-1">
              <label className="text-[14px] font-semibold text-foreground">
                Use Case / Description <span className="text-accent-danger">*</span>
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe why you need this and how it helps you..."
                className="w-full flex-1 min-h-[140px] bg-surface-canvas text-[14px] resize-none"
              />
              <div className="flex justify-between items-center mt-1">
                <span className="text-[12px] text-primary font-medium flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Cyber Slate semantic token analysis
                </span>
                <span className="text-[12px] text-secondary-foreground">
                  {description.length} / 500 characters
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between mt-6 pt-6 border-t border-border">
            <Button
              variant="ghost"
              onClick={onClose}
              className="text-secondary-foreground"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={!title.trim() || !description.trim()}
            >
              Submit Request
            </Button>
          </div>
        </div>

        {/* Right Side: 0-Neuron Real-Time Duplicate Check */}
        <div className="w-full md:w-[420px] bg-surface-canvas p-8 flex flex-col overflow-y-auto">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-full bg-primary-container flex items-center justify-center">
              <Search className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">Similar Requests</h3>
              <p className="text-[11px] text-secondary-foreground font-mono">0-Neuron Lexical Duplicate Engine</p>
            </div>
          </div>

          <div className="mb-4">
            {duplicateMatches.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-primary bg-primary-container px-2.5 py-1 rounded-md">
                <ShieldAlert className="w-3.5 h-3.5" />
                {duplicateMatches.length} Similar Existing Request{duplicateMatches.length > 1 ? 's' : ''} Found
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-secondary-foreground bg-surface-highest px-2.5 py-1 rounded-md">
                Zero AI Quota Consumed (D1 SQLite LIKE)
              </span>
            )}
            <p className="text-[13px] text-secondary-foreground mt-2 leading-relaxed">
              {duplicateMatches.length > 0
                ? "Similar existing requests found — vote instead? Upvoting an active ticket boosts its priority for Sofia's triage without fragmenting demand."
                : "We index active feature requests in real-time as you type. If your idea already exists, you can upvote it immediately."}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {isSearching && (
              <div className="text-center py-6 text-secondary-foreground text-[13px]">
                Checking for duplicates in SQLite...
              </div>
            )}

            {!isSearching && duplicateMatches.map((match) => (
              <div
                key={match.id}
                className="bg-surface border border-border p-4 rounded-xl shadow-sm hover:border-primary/40 transition-colors"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-mono bg-surface-highest px-2 py-0.5 rounded text-secondary-foreground">
                    {match.category || 'General'}
                  </span>
                  <span className="text-[11px] font-bold text-primary bg-primary-container px-2 py-0.5 rounded-full">
                    {match.status}
                  </span>
                </div>
                <h4 className="text-[14px] font-semibold text-foreground mb-2 leading-snug">
                  {match.title}
                </h4>
                {match.description && (
                  <p className="text-[12px] text-secondary-foreground line-clamp-2 mb-3">
                    {match.description}
                  </p>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[12px] text-secondary-foreground font-medium mb-3">
                  <span className="flex items-center gap-1 text-primary">
                    <ThumbsUp className="w-3 h-3" /> {match.votes} votes
                  </span>
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    onVoteExisting(match.id);
                    onClose();
                  }}
                  className="w-full text-[13px] flex items-center justify-center gap-2 hover:bg-primary hover:text-primary-foreground"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  Vote on this instead {isEnterprise && <span className="text-[11px] font-bold">(+5x)</span>}
                </Button>
              </div>
            ))}

            {!isSearching && debouncedQuery.length >= 2 && duplicateMatches.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-center bg-surface border border-dashed border-border rounded-xl p-4">
                <CheckCircle2 className="w-6 h-6 text-primary mb-2" />
                <p className="text-[13px] font-medium text-foreground">No duplicates found!</p>
                <p className="text-[12px] text-secondary-foreground mt-1">
                  You are the first requester for this idea. Submit away!
                </p>
              </div>
            )}

            {!isSearching && debouncedQuery.length < 2 && (
              <div className="text-center py-8 text-secondary-foreground text-[13px] bg-surface/50 border border-border/40 rounded-xl p-4">
                Type at least 2 characters in the title to trigger 0-neuron duplicate detection...
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
