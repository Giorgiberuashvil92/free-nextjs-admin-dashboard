import { getPanelBackendBaseUrl, PANEL_AUTH_COOKIE } from "@/lib/panelAuthConfig";
import { NextRequest, NextResponse } from "next/server";

/** EUROINS-ის ხელით მინიჭება ან მოხსნა ერთ მომხმარებელზე. */
export async function POST(request: NextRequest) {
  const token = request.cookies.get(PANEL_AUTH_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ message: "ავტორიზაცია საჭიროა" }, { status: 401 });
  }

  try {
    const response = await fetch(`${getPanelBackendBaseUrl()}/euroins/admin/manual`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: await request.text(),
      cache: "no-store",
    });
    const body = await response.json().catch(() => ({ message: `ბექენდის პასუხი: ${response.status}` }));
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ message: "ბექენდიდან პასუხი ვერ მივიღეთ" }, { status: 502 });
  }
}
