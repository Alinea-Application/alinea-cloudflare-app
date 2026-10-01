import { useState } from 'react';
import { X, Sparkles, ThumbsUp } from 'lucide-react';
import { authClient } from '../../lib/auth-client';

interface FeatureRequestModalProps {
  onClose: () => void;
  onSubmit: (title: string, description: string) => void;
  onVoteExisting: (id: string) => void;
}

export function FeatureRequestModal({ onClose, onSubmit, onVoteExisting }: FeatureRequestModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const { data: session } = authClient.useSession();
  
  // Dummy AI matches for UI demonstration
  const aiMatches = title.length > 5 ? [
    { id: 'REQ-4091', title: 'Slack & Teams integration for real-time ticket alerts', votes: 42, match: '94%', status: 'Under Review' },
    { id: 'REQ-3820', title: 'Webhook event triggers for external workflow automation', votes: 28, match: '81%', status: 'Planned' }
  ] : [];

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface w-full max-w-5xl rounded-2xl shadow-xl border border-border flex flex-col md:flex-row overflow-hidden max-h-[90vh]">
        
        {/* Left Side: Form */}
        <div className="flex-1 p-8 flex flex-col border-r border-border overflow-y-auto">
          <div className="flex items-start justify-between mb-8">
            <div>
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                <Sparkles className="w-6 h-6 text-primary" />
                What feature would make your life easier?
              </h2>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-[12px] font-medium text-primary bg-primary-container px-2 py-0.5 rounded-full">
                  {(session?.user as any)?.role === 'enterprise' ? 'Enterprise Tier' : 'Standard Tier'}
                </span>
                <span className="text-[12px] text-secondary-foreground">
                  Form for {session?.user?.name} with live AI duplicate detection.
                </span>
              </div>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-surface-highest rounded-full text-secondary-foreground hover:text-foreground">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col gap-6 flex-1">
            <div className="flex flex-col gap-2">
              <label className="text-[14px] font-semibold text-foreground">
                Feature Title <span className="text-accent-danger">*</span>
              </label>
              <input 
                type="text" 
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Automated Slack webhook alerts for sprint updates"
                className="w-full bg-surface-canvas border border-border rounded-lg px-4 py-3 text-[14px] focus:outline-none focus:border-primary text-foreground"
              />
            </div>

            <div className="flex flex-col gap-2 flex-1">
              <label className="text-[14px] font-semibold text-foreground">
                Use Case / Description <span className="text-accent-danger">*</span>
              </label>
              <textarea 
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe why you need this and how it helps you..."
                className="w-full flex-1 min-h-[150px] bg-surface-canvas border border-border rounded-lg px-4 py-3 text-[14px] focus:outline-none focus:border-primary text-foreground resize-none"
              />
              <div className="flex justify-between items-center mt-1">
                <span className="text-[12px] text-primary font-medium flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Semantic token analysis active
                </span>
                <span className="text-[12px] text-secondary-foreground">
                  {description.length} / 500 characters
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between mt-8 pt-6 border-t border-border">
            <button 
              onClick={onClose}
              className="px-6 py-2.5 rounded-lg font-medium text-[14px] text-secondary-foreground hover:bg-surface-highest transition-colors"
            >
              Cancel
            </button>
            <button 
              onClick={() => { onSubmit(title, description); onClose(); }}
              disabled={!title || !description}
              className="px-6 py-2.5 rounded-lg font-medium text-[14px] bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Submit Request
            </button>
          </div>
        </div>

        {/* Right Side: AI Suggestions */}
        <div className="w-full md:w-[400px] bg-surface-canvas p-8 flex flex-col overflow-y-auto">
          <div className="flex items-center gap-2 mb-6">
            <div className="w-8 h-8 rounded-full bg-primary-container flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-primary" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Wait, is it one of these?</h3>
          </div>
          
          <div className="mb-6">
            <span className="inline-flex text-[12px] font-medium text-primary bg-primary-container px-2 py-1 rounded-md">
              AI Semantic Matching Active • {aiMatches.length} Potential Matches Found
            </span>
            <p className="text-[13px] text-secondary-foreground mt-3 leading-relaxed">
              We indexed active feature requests in real-time. Upvoting an existing ticket expedites engineering review.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {aiMatches.map(match => (
              <div key={match.id} className="bg-surface border border-border p-4 rounded-xl shadow-sm">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-mono bg-surface-highest px-2 py-0.5 rounded text-secondary-foreground">{match.id}</span>
                  <span className="text-[11px] font-bold text-primary bg-primary-container px-2 py-0.5 rounded-full">{match.match} Match</span>
                </div>
                <h4 className="text-[14px] font-semibold text-foreground mb-3">{match.title}</h4>
                <div className="flex items-center gap-3 mb-4 text-[12px] text-secondary-foreground font-medium">
                  <span className="flex items-center gap-1"><ThumbsUp className="w-3 h-3" /> {match.votes} weighted votes</span>
                  <span>•</span>
                  <span>Status: {match.status}</span>
                </div>
                <button 
                  onClick={() => { onVoteExisting(match.id); onClose(); }}
                  className="w-full py-2 bg-surface-highest hover:bg-primary hover:text-primary-foreground text-foreground rounded-lg text-[13px] font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  Vote on this instead <span className="bg-primary-container/30 px-1.5 rounded text-[11px]">+5x</span>
                </button>
              </div>
            ))}
            {aiMatches.length === 0 && (
              <div className="text-center py-8 text-secondary-foreground text-[13px]">
                Type a title to see AI suggestions...
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
