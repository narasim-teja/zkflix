import { NextRequest, NextResponse } from 'next/server';

// Netflix domains we'll proxy
const NETFLIX_DOMAINS = ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxext.com'];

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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { url, method = 'GET', headers = {}, body: requestBody } = body;

    console.log('[Proxy] Received request for:', url);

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
    
    HEADERS_TO_REMOVE.forEach(header => {
      responseHeaders.delete(header);
    });

    // Add permissive headers
    responseHeaders.set('Access-Control-Allow-Origin', '*');
    responseHeaders.set('Access-Control-Allow-Methods', '*');
    responseHeaders.set('Access-Control-Allow-Headers', '*');
    responseHeaders.set('X-Frame-Options', 'ALLOWALL');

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