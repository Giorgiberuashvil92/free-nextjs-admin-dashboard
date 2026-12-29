import { getPanelBackendBaseUrl, PANEL_AUTH_COOKIE } from "@/lib/panelAuthConfig";
import { NextRequest, NextResponse } from "next/server";

const VIEWS = new Set(["analytics", "transactions", "charge-history", "lost-subscribers"]);

/** გადახდების ანალიტიკა და სია, პანელის ტოკენით. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  if (!VIEWS.has(view)) return NextResponse.json({ message: "არ მოიძებნა" }, { status: 404 });
  const token = request.cookies.get(PANEL_AUTH_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: "ავტორიზაცია საჭიროა" }, { status: 401 });

  try {
    const response = await fetch(`${getPanelBackendBaseUrl()}/api/payments/admin/${view}${request.nextUrl.search}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const body = await response.json().catch(() => ({ message: `ბექენდის პასუხი: ${response.status}` }));
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ message: "ბექენდიდან პასუხი ვერ მივიღეთ" }, { status: 502 });
  }
}
