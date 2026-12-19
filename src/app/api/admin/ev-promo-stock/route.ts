import { requirePanelSession } from "@/lib/requirePanelSession";
import { getMarteBackendBaseUrl, getSupportChatAgentKey } from "@/lib/supportChatMarte";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/** Codes are worth money, so the backend is only reached through a panel session. */
async function proxy(request: NextRequest) {
  const denied = await requirePanelSession(request);
  if (denied) return denied;

  try {
    const post = request.method === "POST";
    const res = await fetch(`${getMarteBackendBaseUrl()}/ev-charging/promo-code/stock`, {
      method: request.method,
      headers: {
        "x-support-agent-key": getSupportChatAgentKey(),
        ...(post ? { "Content-Type": "application/json" } : {}),
      },
      body: post ? await request.text() : undefined,
      cache: "no-store",
    });
    return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export const GET = proxy;
export const POST = proxy;
