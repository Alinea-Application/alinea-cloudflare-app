import { ChevronUp, Tag } from 'lucide-react';
import { Button } from "@/components/ui/button";

interface FeatureCardProps {
  id: string;
  title: string;
  description: string;
  votes: number;
  status: string;
  category?: string;
  priority?: string;
  tags?: string;
  onVote: (id: string) => void;
}

const getCategoryColor = (category?: string) => {
  switch (category) {
    case 'Security':
      return 'bg-accent-danger/15 text-accent-danger border-accent-danger/30';
    case 'Performance':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'Integration':
      return 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30';
    case 'Reporting':
      return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30';
    case 'Mobile':
      return 'bg-purple-500/15 text-purple-400 border-purple-500/30';
    case 'UI/UX':
    default:
      return 'bg-primary-container text-primary border-primary/20';
  }
};

const getPriorityColor = (priority?: string) => {
  switch (priority) {
    case 'Critical':
      return 'bg-accent-danger/20 text-accent-danger border-accent-danger/40 font-bold';
    case 'High':
      return 'bg-amber-500/20 text-amber-400 border-amber-500/40 font-semibold';
    case 'Medium':
      return 'bg-surface-highest text-secondary-foreground border-border';
    case 'Low':
    default:
      return 'bg-surface-canvas text-muted-foreground border-border';
  }
};

const getStatusColor = (status?: string) => {
  switch (status) {
    case 'Trending':
      return 'bg-primary-container text-primary border-primary/30';
    case 'Under Review':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'Planned':
      return 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30';
    case 'Released':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    default:
      return 'bg-surface-highest text-secondary-foreground border-border';
  }
};

export function FeatureCard({
  id,
  title,
  description,
  votes,
  status,
  category = 'UI/UX',
  priority = 'Medium',
  tags,
  onVote,
}: FeatureCardProps) {
  const parsedTags = tags
    ? tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="flex bg-surface border border-border rounded-xl p-4 sm:p-5 hover:border-border/80 hover:shadow-md transition-all gap-4 sm:gap-6 items-start sm:items-center">
      {/* Vote Button as UI Primitive */}
      <Button
        variant="ghost"
        onClick={() => onVote(id)}
        className="flex flex-col items-center justify-center min-w-[90px] sm:min-w-[105px] h-auto py-3 px-2 bg-primary-container text-primary rounded-lg hover:bg-primary hover:text-primary-foreground transition-colors group shrink-0"
        title="Vote on this feature"
      >
        <ChevronUp className="w-5 h-5 mb-0.5 group-hover:-translate-y-0.5 transition-transform" />
        <span className="text-[22px] font-extrabold leading-none">{votes}</span>
        <span className="text-[10px] font-semibold tracking-wider uppercase mt-1 opacity-90">
          Votes
        </span>
      </Button>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        {/* Badges Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${getCategoryColor(
              category
            )}`}
          >
            {category}
          </span>
          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${getPriorityColor(
              priority
            )}`}
          >
            {priority}
          </span>
          {parsedTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 text-[11px] font-mono bg-surface-canvas text-secondary-foreground border border-border px-1.5 py-0.5 rounded"
            >
              <Tag className="w-2.5 h-2.5 text-muted-foreground" />
              {tag}
            </span>
          ))}
        </div>

        {/* Title */}
        <h3 className="text-[16px] font-semibold text-foreground leading-snug">
          {title}
        </h3>

        {/* Description */}
        <p className="text-[13px] text-secondary-foreground line-clamp-2 leading-relaxed">
          {description || 'No description provided.'}
        </p>
      </div>

      {/* Status Badge */}
      <div className="hidden sm:flex flex-col items-end justify-center min-w-[110px] shrink-0">
        <span
          className={`px-3 py-1 rounded-full text-[12px] font-semibold border ${getStatusColor(
            status
          )}`}
        >
          {status}
        </span>
      </div>
    </div>
  );
}
