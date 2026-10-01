import { ChevronUp } from 'lucide-react';

interface FeatureCardProps {
  id: string;
  title: string;
  description: string;
  votes: number;
  status: string;
  onVote: (id: string) => void;
}

export function FeatureCard({ id, title, description, votes, status, onVote }: FeatureCardProps) {
  return (
    <div className="flex bg-surface border border-border rounded-xl p-4 hover:shadow-md transition-shadow gap-6 items-center">
      {/* Vote Box */}
      <div 
        onClick={() => onVote(id)}
        className="flex flex-col items-center justify-center min-w-[120px] bg-primary-container text-primary rounded-lg p-3 cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
      >
        <ChevronUp className="w-6 h-6 mb-1" />
        <span className="text-[24px] font-bold leading-none">{votes}</span>
        <span className="text-[10px] font-medium tracking-wide uppercase mt-1 opacity-80">
          Weighted Pts
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <h3 className="text-[16px] font-semibold text-foreground mb-1 truncate">{title}</h3>
        <p className="text-[14px] text-secondary-foreground line-clamp-2">
          {description || "No description provided."}
        </p>
      </div>

      {/* Metadata/Status */}
      <div className="flex flex-col items-end justify-center min-w-[100px]">
        <div className="px-3 py-1 bg-surface-highest rounded-full text-[12px] font-medium text-secondary-foreground">
          {status}
        </div>
      </div>
    </div>
  );
}
