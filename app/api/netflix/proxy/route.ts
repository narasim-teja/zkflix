import { NextRequest, NextResponse } from 'next/server';

// Netflix domains we'll proxy
const NETFLIX_DOMAINS = ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxext.com'];

// TEE backend configuration
const TEE_BACKEND_URL = process.env.TEE_BACKEND_URL || 'http://localhost:3001';
const TEE_ENABLED = process.env.TEE_ENABLED === 'true';

// Headers to remove from Netflix responses
const HEADERS_TO_REMOVE = [
  'x-frame-options',
  'content-security-policy',
  'x-content-security-policy',
  'x-content-type-options',
  'cross-origin-embedder-policy',
  'cross-origin-opener-policy',
  'cross-origin-resource-policy',
  'permissions-policy',
  'feature-policy',
  'strict-transport-security'
];

// Helper function to get cookies from TEE
async function getTEECookies(sessionToken: string, domain: string): Promise<string | null> {
  if (!TEE_ENABLED) {
    console.log('[Proxy] TEE not enabled, skipping cookie fetch');
    return null;
  }
  
  try {
    console.log('[Proxy] Fetching cookies from TEE for domain:', domain);
    console.log('[Proxy] TEE backend URL:', TEE_BACKEND_URL);
    
    const response = await fetch(`${TEE_BACKEND_URL}/api/tee/proxy/cookies/${domain}`, {
      headers: {
        'Authorization': `Bearer ${sessionToken}`,
      },
    });
    
    console.log('[Proxy] TEE response status:', response.status);
    console.log('[Proxy] TEE response ok:', response.ok);
    
    if (response.ok) {
      const data = await response.json();
      console.log('[Proxy] TEE response data keys:', Object.keys(data));
      console.log('[Proxy] Cookie header length:', data.cookieHeader?.length || 0);
      return data.cookieHeader;
    } else {
      const errorText = await response.text();
      console.error('[Proxy] TEE error response:', errorText);
    }
  } catch (error) {
    console.error('[Proxy] Failed to get TEE cookies:', error);
  }
  
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { url, method = 'GET', headers = {}, body: requestBody, sessionToken } = body;

    console.log('[Proxy] Received request for:', url);
    console.log('[Proxy] TEE enabled:', TEE_ENABLED);
    console.log('[Proxy] Has session token:', !!sessionToken);
    console.log('[Proxy] Session token preview:', sessionToken ? sessionToken.substring(0, 30) + '...' : 'null');

    // Validate URL
    const targetUrl = new URL(url);
    const isNetflixDomain = NETFLIX_DOMAINS.some(domain => 
      targetUrl.hostname.includes(domain)
    );

    if (!isNetflixDomain) {
      return NextResponse.json(
        { error: 'Only Netflix domains are allowed' },
        { status: 403 }
      );
    }

    // Prepare headers for the proxied request
    const proxyHeaders = new Headers(headers);
    
    // Add/modify headers to appear more legitimate
    proxyHeaders.set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    proxyHeaders.set('Accept', headers.Accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8');
    proxyHeaders.set('Accept-Language', headers['Accept-Language'] || 'en-US,en;q=0.9');
    proxyHeaders.set('Cache-Control', 'no-cache');
    proxyHeaders.delete('Origin');
    proxyHeaders.delete('Referer');
    
    // Get cookies from TEE if available
    if (TEE_ENABLED && sessionToken) {
      const teeCookies = await getTEECookies(sessionToken, targetUrl.hostname);
      if (teeCookies) {
        console.log('[Proxy] Adding TEE cookies for domain:', targetUrl.hostname);
        console.log('[Proxy] Cookie preview:', teeCookies.substring(0, 100) + '...');
        // Merge with existing cookies if any
        const existingCookies = proxyHeaders.get('Cookie');
        if (existingCookies) {
          proxyHeaders.set('Cookie', `${existingCookies}; ${teeCookies}`);
        } else {
          proxyHeaders.set('Cookie', teeCookies);
        }
      } else {
        console.log('[Proxy] No TEE cookies available for token:', sessionToken.substring(0, 20) + '...');
      }
    } else {
      console.log('[Proxy] TEE disabled or no session token. TEE_ENABLED:', TEE_ENABLED, 'Has token:', !!sessionToken);
    }
    
    // Force origin headers to appear as first-party
    proxyHeaders.set('Origin', targetUrl.origin);
    proxyHeaders.set('Referer', targetUrl.origin + '/');
    proxyHeaders.set('Sec-Fetch-Site', 'same-origin');
    proxyHeaders.set('Sec-Fetch-Mode', 'navigate');
    proxyHeaders.set('Sec-Fetch-Dest', 'document');
    
    // Add headers that Netflix might check for API requests
    if (url.includes('/api/')) {
      proxyHeaders.set('X-Netflix.request.client.user.guid', 'NFCDCH-02-' + Math.random().toString(36).substring(2, 15));
    }

    // Make the request to Netflix
    console.log('[Proxy] Fetching from Netflix...');
    let response;
    
    try {
      response = await fetch(url, {
        method,
        headers: proxyHeaders,
        body: method !== 'GET' && method !== 'HEAD' ? requestBody : undefined,
        redirect: 'manual', // Handle redirects manually
      });
    } catch (fetchError) {
      console.error('[Proxy] Fetch error:', fetchError);
      return NextResponse.json(
        { error: 'Failed to fetch from Netflix', details: fetchError instanceof Error ? fetchError.message : 'Unknown error' },
        { status: 502 }
      );
    }

    console.log('[Proxy] Netflix response status:', response.status);

    // Handle redirects
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('Location');
      if (location) {
        console.log('[Proxy] Redirect to:', location);
        // Return redirect info to client
        return NextResponse.json({
          redirect: true,
          location,
          status: response.status
        });
      }
    }

    // Clone the response headers and remove security headers
    const responseHeaders = new Headers(response.headers);
    
    // Log original headers for debugging
    console.log('[Proxy] Original X-Frame-Options:', response.headers.get('x-frame-options'));
    console.log('[Proxy] Original CSP:', response.headers.get('content-security-policy'));
    
    HEADERS_TO_REMOVE.forEach(header => {
      if (responseHeaders.has(header)) {
        console.log('[Proxy] Removing header:', header);
        responseHeaders.delete(header);
      }
    });

    // Add permissive headers
    responseHeaders.set('Access-Control-Allow-Origin', '*');
    responseHeaders.set('Access-Control-Allow-Methods', '*');
    responseHeaders.set('Access-Control-Allow-Headers', '*');
    responseHeaders.set('X-Frame-Options', 'ALLOWALL');
    
    console.log('[Proxy] Final X-Frame-Options:', responseHeaders.get('x-frame-options'));

    // Remove content-encoding header to avoid decoding issues
    responseHeaders.delete('content-encoding');
    responseHeaders.delete('content-length'); // Remove since we're modifying the body

    // Get response body as arrayBuffer first
    const buffer = await response.arrayBuffer();
    
    // Check if it's HTML content
    const contentType = responseHeaders.get('content-type') || '';
    
    if (contentType.includes('text/html')) {
      console.log('[Proxy] Processing HTML response...');
      
      // Convert to text for HTML processing
      const decoder = new TextDecoder('utf-8');
      let htmlContent = decoder.decode(buffer);
      
      // Debug: Check if HTML contains Netflix content
      console.log('[Proxy] HTML response size:', htmlContent.length, 'bytes');
      console.log('[Proxy] HTML contains "Sign In":', htmlContent.includes('Sign In'));
      console.log('[Proxy] HTML contains "Netflix":', htmlContent.includes('Netflix'));
      console.log('[Proxy] HTML contains "billboard":', htmlContent.includes('billboard'));
      console.log('[Proxy] HTML contains "row-with-x-columns":', htmlContent.includes('row-with-x-columns'));
      console.log('[Proxy] HTML contains "data-uia":', htmlContent.includes('data-uia'));
      console.log('[Proxy] HTML title:', htmlContent.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || 'No title found');
      
      // Check for API endpoints in the HTML
      const apiMatches = htmlContent.match(/\/api\/[^"'\s]+/g);
      if (apiMatches) {
        console.log('[Proxy] Found API endpoints:', apiMatches.slice(0, 3));
      }
      
      // Inject base tag to handle relative URLs
      htmlContent = htmlContent.replace(
        /<head[^>]*>/i,
        `<head><base href="${targetUrl.origin}/">`
      );

      // Remove any frame-busting JavaScript
      htmlContent = htmlContent.replace(
        /if\s*\(\s*top\s*!==?\s*self\s*\)/gi,
        'if (false)'
      );
      
      // Remove any X-Frame-Options meta tags
      htmlContent = htmlContent.replace(
        /<meta[^>]*http-equiv=["']?x-frame-options["']?[^>]*>/gi,
        ''
      );
      
      // Return modified HTML
      return new Response(htmlContent, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders
      });
    } else {
      // For non-HTML content, return as-is
      return new Response(buffer, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders
      });
    }

  } catch (error) {
    console.error('[Proxy] Error:', error);
    return NextResponse.json(
      { error: 'Proxy request failed', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

// Handle OPTIONS requests for CORS
export async function OPTIONS(request: NextRequest) {
  return new Response(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': '*',
    },
  });
}