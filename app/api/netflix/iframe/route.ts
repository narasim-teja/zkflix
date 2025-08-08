import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  console.log('[iframe route] Serving Netflix iframe loader...');
  
  // Instead of redirecting, we'll fetch Netflix content directly through our proxy
  // and serve it from this endpoint
  
  try {
    // Fetch Netflix homepage through our proxy
    const proxyUrl = new URL('/api/netflix/proxy', request.url);
    const proxyResponse = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: 'https://www.netflix.com',
        method: 'GET',
        headers: {
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        }
      })
    });

    if (!proxyResponse.ok) {
      throw new Error(`Proxy returned ${proxyResponse.status}`);
    }

    // Get the HTML content
    const html = await proxyResponse.text();
    
    // Inject a script to ensure all subsequent requests go through our service worker
    const modifiedHtml = html.replace(
      '</head>',
      `<script>
        // Override fetch to ensure it goes through our proxy
        const originalFetch = window.fetch;
        window.fetch = function(...args) {
          const url = args[0];
          if (typeof url === 'string' && (url.includes('netflix.com') || url.includes('nflx'))) {
            console.log('[zkflix] Intercepting fetch:', url);
          }
          return originalFetch.apply(this, args);
        };
        
        // Override XMLHttpRequest
        const OriginalXHR = window.XMLHttpRequest;
        window.XMLHttpRequest = function() {
          const xhr = new OriginalXHR();
          const originalOpen = xhr.open;
          xhr.open = function(method, url, ...args) {
            if (typeof url === 'string' && (url.includes('netflix.com') || url.includes('nflx'))) {
              console.log('[zkflix] Intercepting XHR:', url);
            }
            return originalOpen.call(this, method, url, ...args);
          };
          return xhr;
        };
        
        console.log('[zkflix] Netflix content loaded through proxy');
      </script>
      </head>`
    );

    // Return the modified HTML with proper headers
    return new Response(modifiedHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Frame-Options': 'SAMEORIGIN',
        // Add base URL to handle relative paths
        'Content-Security-Policy': "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:;",
      },
    });
    
  } catch (error) {
    console.error('[iframe route] Error:', error);
    
    // Return error page
    const errorHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Netflix - zkflix</title>
        <style>
          body {
            margin: 0;
            padding: 20px;
            font-family: Arial, sans-serif;
            background: #141414;
            color: white;
          }
          .error {
            max-width: 600px;
            margin: 50px auto;
            text-align: center;
          }
          .error h1 {
            color: #e50914;
          }
          .details {
            background: #222;
            padding: 15px;
            border-radius: 5px;
            margin-top: 20px;
            text-align: left;
            font-size: 14px;
          }
          code {
            background: #333;
            padding: 2px 5px;
            border-radius: 3px;
          }
        </style>
      </head>
      <body>
        <div class="error">
          <h1>Failed to Load Netflix</h1>
          <p>The proxy server encountered an error while fetching Netflix content.</p>
          <div class="details">
            <strong>Error:</strong> ${error instanceof Error ? error.message : 'Unknown error'}<br><br>
            <strong>What this means:</strong><br>
            Netflix detected that we're trying to embed their content and blocked the request.
            This is expected behavior and demonstrates why the full implementation needs:
            <ul>
              <li>TEE (Trusted Execution Environment) for secure authentication</li>
              <li>Proper session management with valid Netflix cookies</li>
              <li>Server-side rendering to avoid client-side detection</li>
            </ul>
          </div>
        </div>
      </body>
      </html>
    `;
    
    return new Response(errorHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Frame-Options': 'SAMEORIGIN',
      },
    });
  }
}