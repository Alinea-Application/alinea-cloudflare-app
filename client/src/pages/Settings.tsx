import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { cn } from '../lib/utils';
import { CreditCard, Check, Sparkles, ExternalLink } from 'lucide-react';

type WorkspaceTier = 'free' | 'pro' | 'enterprise';

interface WorkspaceSettings {
  tier: WorkspaceTier;
  usageToday: number;
  limit: number;
  resetTime: string;
  dodPreset?: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
}

const TIERS: Array<{
  id: WorkspaceTier;
  name: string;
  priceLabel: string;
  limitLabel: string;
  description: string;
}> = [
  {
    id: 'free',
    name: 'Free',
    priceLabel: '€0 / month',
    limitLabel: '5 requests / day',
    description: 'Essential triage & manual story refinement for small teams.',
  },
  {
    id: 'pro',
    name: 'Pro',
    priceLabel: '€20 / month',
    limitLabel: '50 requests / day',
    description: 'High-speed AI story generation with 2x weighted triage voting.',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    priceLabel: '€80 / month',
    limitLabel: '250 requests / day',
    description: 'Maximum AI throughput, 5x voting weight & cross-team analytics.',
  },
];

export default function Settings() {
  const navigate = useNavigate();
  const { currentProject, setCurrentProject } = useProjectStore();
  const queryClient = useQueryClient();
  const [isDeleting, setIsDeleting] = useState(false);
  const [dodPresetInput, setDodPresetInput] = useState('');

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

  useEffect(() => {
    if (workspaceSettings?.dodPreset !== undefined) {
      setDodPresetInput(workspaceSettings.dodPreset);
    }
  }, [workspaceSettings?.dodPreset]);

  // Handle return redirect from Stripe Checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    const sessionId = params.get('session_id');
    const tier = params.get('tier');

    if (payment === 'success' && currentProject?.id) {
      if (sessionId) {
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/billing/verify-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ sessionId, projectId: currentProject.id }),
        })
          .then((r) => r.json())
          .then((res: any) => {
            if (res?.success) {
              queryClient.invalidateQueries({ queryKey: ['workspaceSettings', currentProject.id] });
              const tierName = res.tier.charAt(0).toUpperCase() + res.tier.slice(1);
              toast.success(`Payment confirmed! Upgraded to ${tierName} tier.`);
            }
          })
          .catch(() => {})
          .finally(() => {
            window.history.replaceState({}, '', window.location.pathname);
          });
      } else {
        const tierName = tier ? tier.charAt(0).toUpperCase() + tier.slice(1) : 'Pro';
        toast.success(`Subscription activated for ${tierName} tier!`);
        queryClient.invalidateQueries({ queryKey: ['workspaceSettings', currentProject.id] });
        window.history.replaceState({}, '', window.location.pathname);
      }
    } else if (payment === 'cancelled') {
      toast.info('Upgrade checkout was cancelled');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [currentProject?.id, queryClient]);

  const updateDodMutation = useMutation({
    mutationFn: async (presetText: string) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/settings/workspace`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          projectId: currentProject?.id,
          dodPreset: presetText,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update Definition of Done preset');
      }

      return res.json() as Promise<{ success: boolean; dodPreset: string }>;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['workspaceSettings', currentProject?.id], (old: any) =>
        old ? { ...old, dodPreset: data.dodPreset } : old
      );
      toast.success('Definition of Done preset saved');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to save Definition of Done preset');
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: async (targetTier: WorkspaceTier) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/billing/create-checkout-session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          projectId: currentProject?.id,
          targetTier,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create checkout session');
      }

      return res.json() as Promise<{ url?: string; simulated?: boolean; tier: WorkspaceTier; limit: number }>;
    },
    onSuccess: (data) => {
      if (data.url) {
        // Redirect to Stripe Checkout (Cards, Apple Pay, MB WAY)
        window.location.href = data.url;
      } else {
        // Dev / Sandbox simulated upgrade
        queryClient.setQueryData(['workspaceSettings', currentProject?.id], (old: any) =>
          old ? { ...old, tier: data.tier, limit: data.limit } : old
        );
        queryClient.invalidateQueries({ queryKey: ['workspaceSettings', currentProject?.id] });
        const tierName = data.tier.charAt(0).toUpperCase() + data.tier.slice(1);
        toast.success(`[Test Mode] Upgraded to ${tierName} tier with Card / MB WAY simulation!`);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to switch subscription tier');
    },
  });

  const portalMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/billing/create-portal-session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          projectId: currentProject?.id,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to open billing portal');
      }

      return res.json() as Promise<{ url: string }>;
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Billing portal unavailable');
    },
  });

  const handleDeleteProject = async () => {
    if (!currentProject) return;
    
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
                    ? 'bg-accent-info/20 text-accent-info border-accent-info/40 font-bold'
                    : currentTier === 'pro'
                    ? 'bg-primary-container text-primary border-primary/30 font-bold'
                    : 'bg-surface-highest text-foreground border-border font-medium'
                )}
              >
                {currentTier.charAt(0).toUpperCase() + currentTier.slice(1)} Tier
              </span>
            </div>
            <p className="text-[14px] text-secondary-foreground">
              Monitor daily AI user story generation quota and upgrade workspace capabilities.
            </p>
          </div>
          {currentTier !== 'free' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => portalMutation.mutate()}
              disabled={portalMutation.isPending}
              className="flex items-center gap-1.5 self-start sm:self-auto"
            >
              <CreditCard className="w-4 h-4" />
              <span>Manage Billing</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </Button>
          )}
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

        {/* Symmetrical Tier Switcher Cards */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Switch Plan Tier</h3>
              <p className="text-xs text-secondary-foreground">Select a subscription tier with Card or MB WAY checkout.</p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground bg-surface-canvas px-2 py-0.5 rounded border border-border">
              Dev Mode Sandbox Active
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {TIERS.map((tierOption) => {
              const isSelected = currentTier === tierOption.id;
              return (
                <div
                  key={tierOption.id}
                  className={cn(
                    "flex flex-col justify-between p-5 rounded-xl border-2 transition-all",
                    isSelected
                      ? "bg-surface-high border-primary shadow-sm"
                      : "bg-surface border-border hover:border-secondary-foreground/40"
                  )}
                >
                  <div className="flex flex-col gap-2 mb-4">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground text-sm">{tierOption.name}</span>
                      {isSelected ? (
                        <span className="text-[11px] font-semibold text-primary bg-primary-container px-2.5 py-0.5 rounded-full border border-primary/30">
                          Current Plan
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-secondary-foreground bg-surface-highest px-2.5 py-0.5 rounded-full border border-border">
                          {tierOption.name} Tier
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="text-lg font-bold text-foreground font-mono">{tierOption.priceLabel}</span>
                    </div>
                    <span className="text-xs font-semibold text-foreground">{tierOption.limitLabel}</span>
                    <span className="text-xs text-secondary-foreground leading-relaxed">{tierOption.description}</span>
                  </div>

                  {isSelected ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full bg-surface-highest text-foreground border-border hover:bg-surface-highest cursor-default font-medium"
                      disabled
                    >
                      <Check className="w-3.5 h-3.5 mr-1 text-primary" />
                      Active Plan
                    </Button>
                  ) : (
                    <Button
                      variant="default"
                      size="sm"
                      className="w-full bg-primary text-primary-foreground hover:bg-primary-hover font-medium shadow-sm"
                      disabled={checkoutMutation.isPending}
                      onClick={() => checkoutMutation.mutate(tierOption.id)}
                    >
                      {checkoutMutation.isPending && checkoutMutation.variables === tierOption.id
                        ? "Connecting..."
                        : tierOption.id === 'free'
                        ? "Downgrade to Free"
                        : `Upgrade to ${tierOption.name}`}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Definition of Done (DoD) Preset Section */}
      <div className="flex flex-col gap-5 bg-surface border border-border p-6 rounded-xl shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <h2 className="text-[18px] font-semibold text-foreground">Definition of Done (DoD) Preset</h2>
            </div>
            <p className="text-[14px] text-secondary-foreground">
              Define the default acceptance criteria checklist applied to tasks across {currentProject?.name || 'this workspace'}.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => updateDodMutation.mutate(dodPresetInput)}
            disabled={updateDodMutation.isPending}
            className="self-start sm:self-auto"
          >
            {updateDodMutation.isPending ? "Saving..." : "Save DoD Preset"}
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="dod-preset-textarea" className="text-xs font-semibold text-foreground">
            Standard Checklist Items (Markdown Format)
          </label>
          <Textarea
            id="dod-preset-textarea"
            value={dodPresetInput}
            onChange={(e) => setDodPresetInput(e.target.value)}
            rows={5}
            placeholder={`- [ ] Implementation satisfies all specified acceptance criteria\n- [ ] Unit, integration, and regression tests pass cleanly\n- [ ] Accessible contrast and keyboard navigation verified\n- [ ] Data persistence and real-time synchronization validated`}
            className="font-mono text-xs bg-surface-canvas border-border text-foreground leading-relaxed"
          />
          <p className="text-xs text-muted-foreground">
            These checklist items are loaded inside the Task Detail modal on the Board whenever team members click "Apply DoD Preset".
          </p>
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
