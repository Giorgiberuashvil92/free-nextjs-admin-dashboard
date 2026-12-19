import { requirePanelSession } from "@/lib/requirePanelSession";
import { getMarteBackendBaseUrl, getSupportChatAgentKey } from "@/lib/supportChatMarte";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const denied = await requirePanelSession(request);
  if (denied) return denied;

  try {
    const { userId } = await params;
    const body = (await request.json().catch(() => ({}))) as { closed?: boolean };
    const res = await fetch(
      `${getMarteBackendBaseUrl()}/support-chat/agent/thread/${encodeURIComponent(userId)}/close`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-support-agent-key": getSupportChatAgentKey(),
        },
        body: JSON.stringify({ closed: body.closed !== false }),
        cache: "no-store",
      },
    );
    return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
