import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Link2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

type Reference = { id: string; system: string; identifier: string; title: string; url: string; status: string | null };
const empty = { system: "", identifier: "", title: "", url: "", status: "" };
const fields = [
  ["system", "System (e.g. GitHub)"],
  ["identifier", "Identifier (e.g. PR #42)"],
  ["title", "Artifact title"],
  ["url", "HTTP or HTTPS URL"],
  ["status", "Status (optional)"],
] as const;

export function ImplementationLinks({ projectId, taskId }: { projectId: string; taskId: string }) {
  const [form, setForm] = useState(empty);
  const queryClient = useQueryClient();
  const key = ["implementation-links", projectId, taskId];
  const base = `${import.meta.env.VITE_API_URL || ""}/api/traceability/${encodeURIComponent(taskId)}/implementation-links`;
  const query = `?projectId=${encodeURIComponent(projectId)}`;
  async function request(url: string, method = "GET", data?: object) {
    const res = await fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" },
      ...(data ? { body: JSON.stringify(data) } : {}) });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Request failed");
    return body;
  }
  const links = useQuery<{ links: Reference[] }>({ queryKey: key, queryFn: () => request(base + query) });
  const add = useMutation({
    mutationFn: () => request(base, "POST", { projectId, ...form }),
    onSuccess: () => { setForm(empty); queryClient.invalidateQueries({ queryKey: key }); toast.success("Reference added"); },
    onError: (error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => request(base + "/" + encodeURIComponent(id) + query, "DELETE"),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: key }); toast.success("Reference removed"); },
    onError: (error) => toast.error(error.message),
  });
  return (
    <section className="border border-border rounded-md bg-surface-canvas p-3 space-y-3">
      <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><Link2 className="w-4 h-4 text-primary" /> Implementation references</h3>
      {links.isPending && <p className="text-xs text-muted-foreground">Loading references…</p>}
      {links.isError && <p role="alert" className="text-xs text-destructive">Unable to load references.</p>}
      {links.data?.links.length === 0 && <p className="text-xs text-muted-foreground">No implementation references yet.</p>}
      {links.data?.links.map((link) => (
        <div key={link.id} className="border border-border rounded-md bg-surface p-2 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <a href={link.url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary break-words underline">
              {link.title} <ExternalLink className="inline w-3 h-3" />
            </a>
            <p className="text-xs text-muted-foreground break-words">{link.system} · {link.identifier}{link.status && " · " + link.status}</p>
          </div>
          <Button type="button" size="icon" variant="ghost" aria-label={`Remove reference ${link.title}`} disabled={remove.isPending}
            onClick={() => remove.mutate(link.id)}><Trash2 className="w-4 h-4" /></Button>
        </div>
      ))}
      <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); add.mutate(); }}>
        <div className="grid gap-2 sm:grid-cols-2">
          {fields.map(([name, label]) => (
            <label key={name} className="text-xs font-medium text-secondary-foreground space-y-1">
              <span>{label}</span>
              <Input value={form[name]} onChange={(event) => setForm((previous) => ({ ...previous, [name]: event.target.value }))}
                required={name !== "status"} type={name === "url" ? "url" : "text"} />
            </label>
          ))}
        </div>
        <Button type="submit" size="sm" disabled={add.isPending || !form.system.trim() || !form.identifier.trim() || !form.title.trim() || !form.url.trim()}>
          {add.isPending ? "Adding…" : "Add reference"}
        </Button>
      </form>
    </section>
  );
}
