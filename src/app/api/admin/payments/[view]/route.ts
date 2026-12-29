import { getPanelBackendBaseUrl, PANEL_AUTH_COOKIE } from "@/lib/panelAuthConfig";
import { NextRequest, NextResponse } from "next/server";

const VIEWS = new Set(["analytics", "transactions", "charge-history", "lost-subscribers"]);
const ACTIONS = new Set(["restore-subscriptions"]);

type Context = { params: Promise<{ view: string }> };

/** გადახდების ანალიტიკა და სია, პანელის ტოკენით. */
export async function GET(request: NextRequest, { params }: Context) {
  return forward(request, (await params).view, VIEWS);
}

export async function POST(request: NextRequest, { params }: Context) {
  return forward(request, (await params).view, ACTIONS, await request.text());
}

async function forward(request: NextRequest, view: string, allowed: Set<string>, payload?: string) {
  if (!allowed.has(view)) return NextResponse.json({ message: "არ მოიძებნა" }, { status: 404 });
  const token = request.cookies.get(PANEL_AUTH_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: "ავტორიზაცია საჭიროა" }, { status: 401 });

  try {
    const response = await fetch(`${getPanelBackendBaseUrl()}/api/payments/admin/${view}${request.nextUrl.search}`, {
      method: request.method,
      headers: { Authorization: `Bearer ${token}`, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) },
      body: payload,
      cache: "no-store",
    });
    const body = await response.json().catch(() => ({ message: `ბექენდის პასუხი: ${response.status}` }));
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ message: "ბექენდიდან პასუხი ვერ მივიღეთ" }, { status: 502 });
  }
}
