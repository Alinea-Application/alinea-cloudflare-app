export async function notificationRequest<T>(projectId: string, path = "", method = "GET"): Promise<T> {
  const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/notifications${path}?projectId=${encodeURIComponent(projectId)}`, {
    method, credentials: "include", headers: { "Content-Type": "application/json" },
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || "Notification request failed");
  return result as T;
}
