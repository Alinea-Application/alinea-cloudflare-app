import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { authClient } from '../lib/auth-client';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';

type InviteDetails = {
  id: string;
  projectId: string;
  projectName: string;
  projectSlug: string;
  inviterName: string;
  inviterEmail: string;
  role: string;
  email: string;
  expiresAt: string | null;
};

export function InviteAccept() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { data: session, isPending: isSessionLoading } = authClient.useSession();
  const { setCurrentProject } = useProjectStore();

  const apiUrl = import.meta.env.VITE_API_URL || '';

  const {
    data: invite,
    isLoading,
    error,
  } = useQuery<InviteDetails>({
    queryKey: ['invite-token', token],
    queryFn: async () => {
      if (!token) throw new Error('Missing invitation token');
      const res = await fetch(`${apiUrl}/api/projects/team/invite-token/${token}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (res.status === 410) {
          throw new Error('This invitation has expired.');
        }
        if (res.status === 404) {
          throw new Error('Invitation not found or has already been accepted.');
        }
        throw new Error(body.error || 'Failed to load invitation details');
      }
      return res.json();
    },
    enabled: !!token,
    retry: false,
  });

  const acceptMutation = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error('Missing invitation token');
      const res = await fetch(`${apiUrl}/api/projects/team/invite-token/${token}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to accept invitation');
      }
      return res.json() as Promise<{
        success: boolean;
        projectId: string;
        projectSlug: string;
      }>;
    },
    onSuccess: (data) => {
      toast.success(
        invite ? `Joined ${invite.projectName} successfully!` : 'Joined workspace successfully!'
      );
      if (invite) {
        setCurrentProject({
          id: data.projectId,
          name: invite.projectName,
          slug: data.projectSlug,
          role: invite.role,
        });
      }
      navigate(`/${data.projectSlug}/board`);
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to accept invitation');
    },
  });

  const handleSignIn = () => {
    navigate(`/login?callbackURL=${encodeURIComponent(window.location.href)}`);
  };

  if (isLoading || isSessionLoading) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
        <div className="rounded-xl border border-border bg-surface p-8 shadow-sm max-w-md w-full text-center">
          <div className="w-12 h-12 rounded-full bg-primary/20 text-primary flex items-center justify-center mx-auto mb-4 font-bold border border-primary/30 animate-pulse">
            A
          </div>
          <h1 className="text-xl font-bold text-foreground mb-2">Workspace Invitation</h1>
          <p className="text-sm text-secondary-foreground">Loading workspace invite details...</p>
        </div>
      </div>
    );
  }

  if (error || !invite) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
        <div className="rounded-xl border border-border bg-surface p-8 shadow-sm max-w-md w-full text-center">
          <div className="w-12 h-12 rounded-full bg-destructive/15 text-destructive flex items-center justify-center mx-auto mb-4 font-bold border border-destructive/30">
            !
          </div>
          <h1 className="text-xl font-bold text-foreground mb-2">Invitation Unavailable</h1>
          <p className="text-sm text-secondary-foreground mb-6">
            {error instanceof Error ? error.message : 'This invitation link is invalid or has expired.'}
          </p>
          <Button variant="outline" onClick={() => navigate('/')} className="w-full">
            Return to Home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
      <div className="rounded-xl border border-border bg-surface p-8 shadow-sm max-w-md w-full text-center">
        <div className="w-14 h-14 rounded-2xl bg-primary/20 text-primary flex items-center justify-center mx-auto mb-4 font-bold text-xl border border-primary/30">
          {invite.projectName.charAt(0).toUpperCase()}
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-foreground mb-1">
          {invite.projectName}
        </h1>
        <p className="text-sm text-secondary-foreground mb-6">
          <span className="font-medium text-foreground">
            {invite.inviterName || invite.inviterEmail}
          </span>{' '}
          has invited you to join as{' '}
          <span className="capitalize font-medium text-foreground">{invite.role}</span>.
        </p>

        <div className="bg-surface-subtle border border-surface-border rounded-lg p-3 mb-6 text-left flex flex-col gap-1.5 text-xs">
          <div className="flex justify-between items-center">
            <span className="text-secondary-foreground">Invited Email:</span>
            <span className="text-foreground font-mono font-medium">{invite.email}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-secondary-foreground">Assigned Role:</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-highest border border-border text-foreground font-medium capitalize">
              {invite.role}
            </span>
          </div>
        </div>

        {session ? (
          <div className="flex flex-col gap-3">
            <div className="text-xs text-secondary-foreground">
              Signed in as <span className="font-semibold text-foreground">{session.user?.email}</span>
            </div>
            <Button
              onClick={() => acceptMutation.mutate()}
              disabled={acceptMutation.isPending}
              className="w-full"
            >
              {acceptMutation.isPending ? 'Accepting...' : 'Accept Invitation'}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-secondary-foreground">
              Sign in with your account to accept this invitation and access the workspace.
            </p>
            <Button onClick={handleSignIn} className="w-full">
              Sign in to accept
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default InviteAccept;
