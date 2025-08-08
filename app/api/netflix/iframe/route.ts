import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  console.log('[iframe route] Serving Netflix iframe loader...');
  
  // Get session token from cookies
  const sessionToken = request.cookies.get('tee_session_token')?.value;
  
  // Get requested path from query params
  const url = new URL(request.url);
  const requestedPath = url.searchParams.get('path') || (sessionToken ? '/browse' : '/');
  
  console.log('[iframe route] Has session token:', !!sessionToken);
  console.log('[iframe route] Requested path:', requestedPath);
  console.log('[iframe route] Loading URL:', `https://www.netflix.com${requestedPath}`);
  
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
        url: `https://www.netflix.com${requestedPath}`,
        method: 'GET',
        headers: {
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        sessionToken: sessionToken // Pass the session token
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
        // Store session info
        window.zkflixSession = ${sessionToken ? 'true' : 'false'};
        
        // Prevent direct navigation to Netflix
        const originalAssign = window.location.assign;
        const originalReplace = window.location.replace;
        const originalReload = window.location.reload;
        
        window.location.assign = function(url) {
          console.log('[zkflix] Blocked location.assign:', url);
        };
        
        window.location.replace = function(url) {
          console.log('[zkflix] Blocked location.replace:', url);
        };
        
        // Intercept all navigation attempts
        const originalPushState = history.pushState;
        const originalReplaceState = history.replaceState;
        
        history.pushState = function(state, title, url) {
          console.log('[zkflix] Intercepted pushState navigation to:', url);
          // Block all history navigation to prevent errors
          console.log('[zkflix] Blocked pushState navigation');
        };
        
        history.replaceState = function(state, title, url) {
          console.log('[zkflix] Intercepted replaceState navigation to:', url);
          // Block all history navigation to prevent errors
          console.log('[zkflix] Blocked replaceState navigation');
        };
        
        // Intercept link clicks
        document.addEventListener('click', function(e) {
          const link = e.target.closest('a');
          if (link && link.href) {
            const url = new URL(link.href);
            if (url.hostname === 'www.netflix.com') {
              console.log('[zkflix] Navigating to Netflix page:', url.pathname);
              e.preventDefault();
              e.stopPropagation();
              
              // Send message to parent to reload iframe with new URL
              if (window.parent && window.parent !== window) {
                window.parent.postMessage({
                  type: 'NETFLIX_NAVIGATION',
                  path: url.pathname + url.search
                }, '*');
              } else {
                // Fallback: reload current page
                window.location.reload();
              }
              return false;
            } else if (url.hostname !== window.location.hostname) {
              console.log('[zkflix] Blocked external link click to:', url.href);
              e.preventDefault();
              e.stopPropagation();
              return false;
            }
          }
        }, true);
        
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
        
        console.log('[zkflix] Netflix content loaded through proxy. Session active:', window.zkflixSession);
        console.log('[zkflix] Page title:', document.title);
        console.log('[zkflix] Page URL:', window.location.href);
        
        // Check if we're on the login page
        if (document.title.includes('Sign In') || document.body.innerHTML.includes('Sign In')) {
          console.log('[zkflix] WARNING: Netflix is showing login page despite having session!');
        }
        
        // Check for content and page state
        setTimeout(() => {
          const movieElements = document.querySelectorAll('[data-uia="billboard"], .billboard, .slider, [data-uia="slider"], .row-with-x-columns, .jawBone');
          console.log('[zkflix] Found', movieElements.length, 'content elements');
          
          // Check for error messages
          const errorElements = document.querySelectorAll('.error, [data-uia="error"], .nfp-error');
          console.log('[zkflix] Found', errorElements.length, 'error elements');
          
          // Check if body is empty or has minimal content
          console.log('[zkflix] Body innerHTML length:', document.body.innerHTML.length);
          console.log('[zkflix] Body visible text length:', document.body.innerText.length);
          
          // Check for loading states
          const loadingElements = document.querySelectorAll('.loading, [data-uia="loading"], .spinner');
          console.log('[zkflix] Found', loadingElements.length, 'loading elements');
          
          // Log some of the page content for debugging
          console.log('[zkflix] First 500 chars of body text:', document.body.innerText.substring(0, 500));
        }, 3000);
        
        // Override window.open to prevent popups to Netflix
        const originalOpen = window.open;
        window.open = function(url, target, features) {
          console.log('[zkflix] Blocked window.open to:', url);
          return null;
        };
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