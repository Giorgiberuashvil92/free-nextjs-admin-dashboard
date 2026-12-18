import { getPanelBackendBaseUrl, PANEL_AUTH_COOKIE } from "@/lib/panelAuthConfig";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(PANEL_AUTH_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ message: "ავტორიზაცია საჭიროა" }, { status: 401 });
  }

  try {
    const response = await fetch(`${getPanelBackendBaseUrl()}/user-analytics`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json({ message: "ბექენდიდან პასუხი ვერ მივიღეთ" }, { status: 502 });
  }
}
