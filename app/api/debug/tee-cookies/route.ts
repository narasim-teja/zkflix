import { NextRequest, NextResponse } from 'next/server';

const TEE_BACKEND_URL = process.env.TEE_BACKEND_URL || 'http://localhost:3001';
const TEE_ENABLED = process.env.TEE_ENABLED === 'true';

export async function GET(request: NextRequest) {
  const sessionToken = request.cookies.get('tee_session_token')?.value;
  
  const debug = {
    TEE_ENABLED,
    TEE_BACKEND_URL,
    hasSessionToken: !!sessionToken,
    sessionTokenPreview: sessionToken ? sessionToken.substring(0, 20) + '...' : null,
    cookies: {},
    error: null
  };
  
  if (TEE_ENABLED && sessionToken) {
    try {
      // Try to get cookies from TEE
      const response = await fetch(`${TEE_BACKEND_URL}/api/tee/proxy/cookies/www.netflix.com`, {
        headers: {
          'Authorization': `Bearer ${sessionToken}`,
        },
      });
      
      debug.teeResponse = {
        status: response.status,
        ok: response.ok,
        headers: Object.fromEntries(response.headers.entries())
      };
      
      if (response.ok) {
        const data = await response.json();
        debug.cookies = {
          hasCookieHeader: !!data.cookieHeader,
          cookieLength: data.cookieHeader?.length || 0,
          cookiePreview: data.cookieHeader ? data.cookieHeader.substring(0, 100) + '...' : null
        };
      } else {
        debug.error = await response.text();
      }
    } catch (error) {
      debug.error = error instanceof Error ? error.message : 'Unknown error';
    }
  }
  
  return NextResponse.json(debug, {
    headers: {
      'Content-Type': 'application/json',
    }
  });
}