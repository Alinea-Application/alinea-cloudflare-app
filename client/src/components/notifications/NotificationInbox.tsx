import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import { notificationRequest } from "./api";

type Notification = { id: string; taskId: string; title: string; kind: string; message: string; createdAt: string; readAt: string | null };
type Inbox = { notifications: Notification[]; unread: number };

export function NotificationInbox({ projectId, slug, userId }: { projectId: string; slug: string; userId: string }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const client = useQueryClient();
  const key = ["notification-inbox", projectId, userId];
  const inbox = useQuery<Inbox>({
    queryKey: key, queryFn: () => notificationRequest<Inbox>(projectId),
    refetchInterval: 15000,
  });
  const markRead = useMutation({
    mutationFn: (id: string | null) => notificationRequest(projectId, id ? `/${encodeURIComponent(id)}/read` : "/read-all", "PATCH"),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
    onError: (error) => toast.error(error.message),
  });
  const unread = inbox.data?.unread || 0;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="icon" className="relative text-secondary-foreground rounded-full" aria-label={`Notifications, ${unread} unread`}
        onClick={() => { setOpen(true); void inbox.refetch(); }}>
        <Bell className="w-5 h-5" />
        {unread > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-primary text-primary-foreground text-[10px] px-1">{unread > 99 ? "99+" : unread}</span>}
      </Button>
      <DialogContent className="bg-surface border-border">
        <DialogHeader><DialogTitle>Notifications</DialogTitle><DialogDescription>{unread} unread · latest 100 notifications</DialogDescription></DialogHeader>
        {inbox.isPending && <p className="text-sm text-muted-foreground">Loading notifications…</p>}
        {inbox.isError && <p role="alert" className="text-sm text-destructive">Unable to load notifications. Try again.</p>}
        {inbox.data?.notifications.length === 0 && <p className="text-sm text-muted-foreground">Follow features to receive updates.</p>}
        <div className="flex justify-end"><Button size="sm" variant="outline" disabled={!unread || markRead.isPending} onClick={() => markRead.mutate(null)}>Mark all read</Button></div>
        <div className="max-h-[55vh] overflow-y-auto space-y-2">
          {inbox.data?.notifications.map((item) => (
            <div key={item.id} className={`rounded-lg border border-border p-3 space-y-2 ${item.readAt ? "bg-surface" : "bg-surface-highest"}`}>
              <p className="text-sm font-semibold text-foreground break-words">{item.title}{!item.readAt && <span className="ml-2 text-xs text-primary">Unread</span>}</p>
              <p className="text-sm text-secondary-foreground break-words">{item.message}</p>
              <p className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { if (!item.readAt) markRead.mutate(item.id); setOpen(false); navigate(`/${slug}/features?feature=${encodeURIComponent(item.taskId)}`); }}>Open feature</Button>
                {!item.readAt && <Button size="sm" variant="ghost" disabled={markRead.isPending} onClick={() => markRead.mutate(item.id)}>Mark read</Button>}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
