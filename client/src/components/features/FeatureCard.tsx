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
      return 'bg-red-50 text-[#991b1b] border-red-200 dark:bg-red-950/40 dark:text-[#fca5a5] dark:border-red-500/30';
    case 'Performance':
      return 'bg-amber-50 text-[#78350f] border-amber-200 dark:bg-amber-950/40 dark:text-[#fbbf24] dark:border-amber-500/30';
    case 'Integration':
      return 'bg-indigo-50 text-[#3730a3] border-indigo-200 dark:bg-indigo-950/40 dark:text-[#a5b4fc] dark:border-indigo-500/30';
    case 'Reporting':
      return 'bg-cyan-50 text-[#0e7490] border-cyan-200 dark:bg-cyan-950/40 dark:text-[#67e8f9] dark:border-cyan-500/30';
    case 'Mobile':
      return 'bg-purple-50 text-[#6b21a8] border-purple-200 dark:bg-purple-950/40 dark:text-[#d8b4fe] dark:border-purple-500/30';
    case 'UI/UX':
    default:
      return 'bg-primary-container text-primary border-primary/20';
  }
};

const getPriorityColor = (priority?: string) => {
  switch (priority) {
    case 'Critical':
      return 'bg-red-50 text-[#991b1b] border-red-200 dark:bg-red-950/40 dark:text-[#fca5a5] dark:border-red-500/30 font-bold';
    case 'High':
      return 'bg-amber-50 text-[#78350f] border-amber-200 dark:bg-amber-950/40 dark:text-[#fbbf24] dark:border-amber-500/30 font-semibold';
    case 'Medium':
      return 'bg-primary-container text-primary border-primary/30';
    case 'Low':
    default:
      return 'bg-surface-highest text-secondary-foreground border-border';
  }
};

const getStatusColor = (status?: string) => {
  switch (status) {
    case 'Trending':
      return 'bg-primary-container text-primary border-primary/30';
    case 'Under Review':
      return 'bg-amber-50 text-[#78350f] border-amber-200 dark:bg-amber-950/40 dark:text-[#fbbf24] dark:border-amber-500/30';
    case 'Planned':
      return 'bg-indigo-50 text-[#3730a3] border-indigo-200 dark:bg-indigo-950/40 dark:text-[#a5b4fc] dark:border-indigo-500/30';
    case 'In Progress':
      return 'bg-blue-50 text-[#1e40af] border-blue-200 dark:bg-blue-950/40 dark:text-[#bfdbfe] dark:border-blue-500/30';
    case 'In Review':
      return 'bg-purple-50 text-[#6b21a8] border-purple-200 dark:bg-purple-950/40 dark:text-[#d8b4fe] dark:border-purple-500/30';
    case 'Released':
      return 'bg-emerald-50 text-[#046c4e] border-emerald-200 dark:bg-emerald-950/40 dark:text-[#4edea3] dark:border-emerald-500/30';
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
