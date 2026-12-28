import { api } from "@/lib/session";
export async function GET(req: Request) {
  const cursor = new URL(req.url).searchParams.get("cursor") ?? "";
  const response = await api(
    "ward/shifts/changes?cursor=" + encodeURIComponent(cursor),
    { signal: AbortSignal.any([req.signal, AbortSignal.timeout(11000)]) },
  ).catch(() => null);
  return new Response(null, {
    status: response?.status ?? 503,
    headers: { "Cache-Control": "private, no-store" },
  });
}
