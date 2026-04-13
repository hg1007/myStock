import { computed, readonly, ref } from "vue";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const pendingCount = ref(0);
interface TrackedFetchOptions {
  trackGlobalLoading?: boolean;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/")) return `${API_BASE}${path}`;
  return `${API_BASE}/${path}`;
}

async function withPending<T>(task: () => Promise<T>): Promise<T> {
  pendingCount.value += 1;
  try {
    return await task();
  } finally {
    pendingCount.value = Math.max(0, pendingCount.value - 1);
  }
}

export async function trackedFetch(path: string, init?: RequestInit, options: TrackedFetchOptions = {}): Promise<Response> {
  const task = () => fetch(buildUrl(path), init);
  if (options.trackGlobalLoading === false) {
    return task();
  }
  return withPending(task);
}

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    const res = await trackedFetch(path, init);
    if (!res.ok) {
      let detail = "";
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        detail = body.error ?? body.message ?? "";
      } catch {
        // ignore non-json error body
      }
      throw new Error(detail ? `${detail} (HTTP ${res.status})` : `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof TypeError) {
      throw new Error("Cannot connect to backend. Please ensure backend is running at http://localhost:3000");
    }
    throw e;
  }
}

export function useRequestLoading() {
  return {
    pendingCount: readonly(pendingCount),
    loading: computed(() => pendingCount.value > 0),
  };
}
