import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';

type WorkspaceTier = 'free' | 'pro' | 'enterprise';

interface WorkspaceSettings {
  tier: WorkspaceTier;
  usageToday: number;
  limit: number;
  resetTime: string;
}

const TIERS: Array<{
  id: WorkspaceTier;
  name: string;
  limitLabel: string;
  description: string;
}> = [
  {
    id: 'free',
    name: 'Free',
    limitLabel: '5 requests / day',
    description: 'Essential triage & manual story refinement for small teams.',
  },
  {
    id: 'pro',
    name: 'Pro',
    limitLabel: '50 requests / day',
    description: 'High-speed AI story generation with weighted triage voting.',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    limitLabel: '250 requests / day',
    description: 'Maximum AI throughput, cross-team analytics & priority quotas.',
  },
];

export default function Settings() {
  const navigate = useNavigate();
  const { currentProject, setCurrentProject } = useProjectStore();
  const queryClient = useQueryClient();
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: workspaceSettings } = useQuery<WorkspaceSettings>({
    queryKey: ['workspaceSettings', currentProject?.id],
    queryFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/settings/workspace?projectId=${currentProject?.id}`,
        {
          credentials: 'include',
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to fetch workspace settings');
      }
      return res.json();
    },
    enabled: !!currentProject?.id,
  });

  const updateTierMutation = useMutation({
    mutationFn: async (targetTier: WorkspaceTier) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/settings/workspace`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          projectId: currentProject?.id,
          tier: targetTier,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update workspace tier');
      }

      return res.json() as Promise<{ success: boolean; tier: WorkspaceTier; limit: number }>;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workspaceSettings', currentProject?.id] });
      const tierName = data.tier.charAt(0).toUpperCase() + data.tier.slice(1);
      if (data.tier === 'pro' || data.tier === 'enterprise') {
        toast.success(`Workspace upgraded to ${tierName} tier`);
      } else {
        toast.success(`Workspace updated to ${tierName} tier`);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to update workspace tier');
    },
  });

  const handleDeleteProject = async () => {
    if (!currentProject) return;
    
    // Quick confirmation dialog
    if (!window.confirm(`Are you absolutely sure you want to delete ${currentProject.name}? This cannot be undone.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/${currentProject.id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      
      if (res.ok) {
        // Clear project and kick them to onboarding so they can select/create another
        setCurrentProject(null);
        navigate('/onboarding');
        toast.success("Workspace deleted successfully.");
      } else {
        const error = await res.json().catch(() => ({}));
        toast.error(error.error || 'Failed to delete project');
      }
    } catch (e) {
      console.error(e);
      toast.error('An error occurred');
    } finally {
      setIsDeleting(false);
    }
  };

  if (!currentProject) return null;

  const currentTier: WorkspaceTier = workspaceSettings?.tier || 'free';
  const usageToday = workspaceSettings?.usageToday ?? 0;
  const limit = workspaceSettings?.limit ?? (currentTier === 'enterprise' ? 250 : currentTier === 'pro' ? 50 : 5);
  const resetTime = workspaceSettings?.resetTime || 'Midnight UTC';
  const percentage = Math.min(100, Math.round((usageToday / (limit || 1)) * 100));

  return (
    <div className="w-full flex flex-col gap-8 pb-12 animate-in fade-in duration-300">
      <div>
        <div className="flex items-center gap-3 mb-2">
          <span className="text-sm font-semibold text-primary border-b-2 border-primary pb-1">
            Workspace Settings
          </span>
          <span className="text-secondary-foreground text-xs">/</span>
          <Link
            to={`/${currentProject?.slug || ''}/settings/profile`}
            className="text-sm font-medium text-secondary-foreground hover:text-foreground pb-1 transition-colors"
          >
            Profile & Account
          </Link>
        </div>
        <h1 className="text-2xl font-bold text-foreground">Project Settings</h1>
        <p className="text-[14px] text-secondary-foreground mt-1">Manage settings, plan tier, and quotas for {currentProject.name}.</p>
      </div>

      {/* Workspace Plan & AI Quota Section */}
      <div className="flex flex-col gap-6 bg-surface border border-border p-6 rounded-xl shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2.5">
              <h2 className="text-[18px] font-semibold text-foreground">Workspace Plan & AI Quota</h2>
              <span
                className={cn(
                  "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                  currentTier === 'enterprise'
                    ? 'bg-accent-info/15 text-accent-info border-accent-info/30'
                    : currentTier === 'pro'
                    ? 'bg-primary-container text-primary border-primary/30'
                    : 'bg-surface-highest text-secondary-foreground border-border'
                )}
              >
                {currentTier.charAt(0).toUpperCase() + currentTier.slice(1)}
              </span>
            </div>
            <p className="text-[14px] text-secondary-foreground">
              Monitor daily AI user story generation quota and upgrade workspace capabilities.
            </p>
          </div>
        </div>

        {/* Live Daily AI Quota Meter */}
        <div className="flex flex-col gap-3 p-4 rounded-lg bg-surface-canvas border border-border">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-foreground">Daily AI Quota Usage</span>
              <span className="text-xs text-muted-foreground">(Resets {resetTime})</span>
            </div>
            <span className="text-sm font-semibold text-foreground font-mono">
              {usageToday} / {limit} AI requests used today
            </span>
          </div>

          <div className="w-full bg-surface-highest h-2.5 rounded-full overflow-hidden border border-border">
            <div
              className={cn(
                "h-full transition-all duration-300 rounded-full",
                percentage >= 100
                  ? "bg-destructive"
                  : percentage >= 80
                  ? "bg-accent-warning"
                  : "bg-primary"
              )}
              style={{ width: `${percentage}%` }}
              role="progressbar"
              aria-valuenow={usageToday}
              aria-valuemin={0}
              aria-valuemax={limit}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-secondary-foreground">
            <span>
              {limit - usageToday > 0
                ? `${limit - usageToday} requests remaining today`
                : "Daily quota limit reached"}
            </span>
            <span>{percentage}% utilized</span>
          </div>
        </div>

        {/* Tier Switcher Buttons */}
        <div className="flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Switch Plan Tier</h3>
            <p className="text-xs text-secondary-foreground">Select a subscription tier to adjust daily AI generation limits.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {TIERS.map((tierOption) => {
              const isSelected = currentTier === tierOption.id;
              return (
                <div
                  key={tierOption.id}
                  className={cn(
                    "flex flex-col justify-between p-4 rounded-lg border transition-all",
                    isSelected
                      ? "bg-surface-high border-primary ring-1 ring-primary"
                      : "bg-surface border-border hover:border-surface-highest"
                  )}
                >
                  <div className="flex flex-col gap-2 mb-4">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground text-sm">{tierOption.name}</span>
                      {isSelected && (
                        <span className="text-[11px] font-semibold text-primary bg-primary-container px-2 py-0.5 rounded-full border border-primary/20">
                          Current
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-foreground">{tierOption.limitLabel}</span>
                    <span className="text-xs text-secondary-foreground leading-relaxed">{tierOption.description}</span>
                  </div>

                  <Button
                    variant={isSelected ? "secondary" : "default"}
                    size="sm"
                    className="w-full"
                    disabled={updateTierMutation.isPending}
                    onClick={() => updateTierMutation.mutate(tierOption.id)}
                  >
                    {updateTierMutation.isPending && updateTierMutation.variables === tierOption.id
                      ? "Switching..."
                      : tierOption.name}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Danger Zone */}
      {currentProject.role === 'owner' && (
        <div className="flex flex-col gap-4 bg-surface border border-destructive/20 p-6 rounded-xl shadow-sm">
          <div>
            <h2 className="text-[16px] font-semibold text-destructive mb-1">Danger Zone</h2>
            <p className="text-[14px] text-secondary-foreground mb-4">Irreversible and destructive actions.</p>
          </div>
          
          <div className="flex items-center justify-between p-4 border border-destructive/10 rounded-lg bg-destructive/5">
            <div className="flex flex-col gap-1.5 pr-4">
              <span className="font-semibold text-foreground text-[14px] leading-none">Delete Workspace</span>
              <span className="text-secondary-foreground text-xs leading-relaxed">Permanently delete this workspace and all of its data. This cannot be undone.</span>
            </div>
            <Button 
              variant="destructive"
              onClick={handleDeleteProject}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete Workspace'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
