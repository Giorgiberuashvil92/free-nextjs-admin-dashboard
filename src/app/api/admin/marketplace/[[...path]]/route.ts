import { requirePanelSession } from "@/lib/requirePanelSession";
import { getMarteBackendBaseUrl, getSupportChatAgentKey } from "@/lib/supportChatMarte";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/** Phones are in the answer, so the backend is only reached through a panel session. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path?: string[] }> },
) {
  const denied = await requirePanelSession(request);
  if (denied) return denied;

  try {
    const { path = [] } = await params;
    const tail = path.map((part) => `/${encodeURIComponent(part)}`).join("");
    const res = await fetch(
      `${getMarteBackendBaseUrl()}/analytics/marketplace${tail}${request.nextUrl.search}`,
      { headers: { "x-support-agent-key": getSupportChatAgentKey() }, cache: "no-store" },
    );
    return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
