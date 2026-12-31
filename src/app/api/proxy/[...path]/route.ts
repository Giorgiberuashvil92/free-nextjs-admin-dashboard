import { PANEL_AUTH_COOKIE } from '@/lib/panelAuthConfig';
import { getSupportChatAgentKey } from '@/lib/supportChatMarte';
import { verifyPanelSessionWithBackend } from '@/lib/verifyPanelSession';
import { NextRequest, NextResponse } from 'next/server';

// Get backend URL based on environment
const getBackendUrl = (request: NextRequest): string => {
  // Environment variable override (highest priority)
  if (process.env.NEXT_PUBLIC_BACKEND_URL) {
    return process.env.NEXT_PUBLIC_BACKEND_URL;
  }
  
  // Development: try localhost backend first, fallback to production
  if (process.env.NODE_ENV === 'development') {
    const localhostBackend = process.env.LOCAL_BACKEND_URL || 'http://localhost:3000';
    // In development, you can set LOCAL_BACKEND_URL to use local backend
    if (process.env.LOCAL_BACKEND_URL) {
      return localhostBackend;
    }
  }
  
  // Production: use production backend
  return 'https://marte-backend-production-90ea2225.up.railway.app';
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const resolvedParams = await params;
  return handleRequest(request, resolvedParams, 'GET');
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const resolvedParams = await params;
  return handleRequest(request, resolvedParams, 'POST');
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const resolvedParams = await params;
  return handleRequest(request, resolvedParams, 'PUT');
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const resolvedParams = await params;
  return handleRequest(request, resolvedParams, 'PATCH');
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const resolvedParams = await params;
  return handleRequest(request, resolvedParams, 'DELETE');
}

async function handleRequest(
  request: NextRequest,
  params: { path: string[] },
  method: string
) {
  try {
    const panelToken = request.cookies.get(PANEL_AUTH_COOKIE)?.value;
    const sessionOk = await verifyPanelSessionWithBackend(panelToken);
    if (!sessionOk) {
      return NextResponse.json({ error: 'ავტორიზაცია საჭიროა.' }, { status: 401 });
    }

    const url = new URL(request.url);
    // კოდირებული სეგმენტი (მაგ. %2F) უცვლელად გადადის
    const path = url.pathname.replace(/^\/api\/proxy\//, '');
    const searchParams = url.searchParams.toString();
    
    // Get primary backend URL
    const backendUrl = `${getBackendUrl(request)}/${path}${searchParams ? `?${searchParams}` : ''}`;
    const primaryBackend = getBackendUrl(request);
    const localhostBackend = process.env.LOCAL_BACKEND_URL || 'http://localhost:3000';

    console.log(`[PROXY] ${method} ${path} -> ${backendUrl}`);

    const incomingContentType = request.headers.get('content-type') || '';
    const isMultipart = incomingContentType.includes('multipart/form-data');

    const headers: HeadersInit = {};

    // ბექენდი ადმინის მისამართებს მხოლოდ პანელის ტოკენით პასუხობს
    headers['authorization'] = `Bearer ${panelToken}`;

    // Keep original multipart Content-Type (incl. boundary). JSON only for non-files.
    if (isMultipart) {
      headers['Content-Type'] = incomingContentType;
    } else if (method !== 'GET' && method !== 'HEAD') {
      headers['Content-Type'] = incomingContentType || 'application/json';
    }

    // Sending SMS costs money, so the backend asks for the panel's key.
    if (path.startsWith('sms/')) {
      headers['x-support-agent-key'] = getSupportChatAgentKey();
    }

    const options: RequestInit = {
      method,
      headers,
    };

    if (method !== 'GET' && method !== 'HEAD') {
      if (isMultipart) {
        // Preserve binary body + multipart boundary for uploads
        options.body = Buffer.from(await request.arrayBuffer());
      } else {
        const body = await request.text();
        if (body) {
          options.body = body;
        }
      }
    }

    let response = await fetch(backendUrl, options);

    // If 404 in development and primary is production, try localhost
    if (response.status === 404 &&
        process.env.NODE_ENV === 'development' &&
        primaryBackend.includes('railway.app')) {
      const localhostUrl = `${localhostBackend}/${path}${searchParams ? `?${searchParams}` : ''}`;
      try {
        const localhostResponse = await fetch(localhostUrl, options);
        if (localhostResponse.status !== 404) response = localhostResponse;
      } catch (localhostError) {
        console.log(`[PROXY] Localhost request failed:`, localhostError);
      }
    }

    // პასუხი ნაკადად გადის: ბუფერში ჩატვირთულს Vercel 4.5 MB-ზე ჭრის
    return new NextResponse(response.body, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[PROXY] Error:', error);
    return NextResponse.json(
      { error: 'Proxy request failed', message: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
