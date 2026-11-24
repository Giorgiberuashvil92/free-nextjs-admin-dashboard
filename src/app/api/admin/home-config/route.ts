import { NextRequest, NextResponse } from "next/server";
import { PANEL_AUTH_COOKIE, getPanelBackendBaseUrl } from "@/lib/panelAuthConfig";

export const dynamic = "force-dynamic";

async function forward(req: NextRequest) {
  const token = req.cookies.get(PANEL_AUTH_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: "ავტორიზაცია საჭიროა" }, { status: 401 });
  try {
    const hasBody = req.method === "PUT";
    const response = await fetch(`${getPanelBackendBaseUrl()}/home-config/admin`, {
      method: req.method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: hasBody ? await req.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    return new NextResponse(response.body, {
      status: response.status,
      headers: {
        "Content-Type": response.headers.get("content-type") ?? "application/json",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ message: "სერვერთან კავშირი ვერ მოხერხდა" }, { status: 502 });
  }
}

export const GET = forward;
export const PUT = forward;
export const DELETE = forward;
