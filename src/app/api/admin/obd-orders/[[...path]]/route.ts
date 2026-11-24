import { NextRequest, NextResponse } from 'next/server';
import { getPanelBackendBaseUrl, PANEL_AUTH_COOKIE } from '@/lib/panelAuthConfig';

type Context = { params: Promise<{ path?: string[] }> };

async function forward(request: NextRequest, context: Context) {
  const token = request.cookies.get(PANEL_AUTH_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: 'ავტორიზაცია საჭიროა' }, { status: 401 });
  const { path = [] } = await context.params;
  if (request.method === 'GET' ? path.length !== 0 : path.length !== 2 || !/^[a-f\d]{24}$/i.test(path[0]) || path[1] !== 'status') {
    return NextResponse.json({ message: 'არასწორი მისამართი' }, { status: 400 });
  }
  try {
    const response = await fetch(`${getPanelBackendBaseUrl()}/obd-orders-admin${path.length ? `/${path.join('/')}` : ''}`, {
      method: request.method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: request.method === 'POST' ? await request.text() : undefined,
      cache: 'no-store',
    });
    const raw = await response.text();
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return NextResponse.json({ message: 'ბექენდმა არასწორი პასუხი დააბრუნა' }, { status: 502 }); }
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'სერვერთან დაკავშირება ვერ მოხერხდა' }, { status: 502 });
  }
}

export { forward as GET, forward as POST };
