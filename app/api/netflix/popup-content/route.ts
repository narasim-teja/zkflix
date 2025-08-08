import { NextRequest, NextResponse } from 'next/server';

const TEE_BACKEND_URL = process.env.TEE_BACKEND_URL || 'http://localhost:3001';

export async function GET(request: NextRequest) {
  console.log('[Popup Content] Serving Netflix content for popup');
  
  const sessionToken = request.cookies.get('tee_session_token')?.value;
  const url = new URL(request.url);
  const path = url.searchParams.get('path') || '/browse';
  
  if (!sessionToken) {
    return new Response('No session token', { status: 401 });
  }
  
  try {
    // Fetch Netflix content through our proxy
    const proxyUrl = new URL('/api/netflix/proxy', request.url);
    const proxyResponse = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: `https://www.netflix.com${path}`,
        method: 'GET',
        headers: {
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        sessionToken: sessionToken
      })
    });

    if (!proxyResponse.ok) {
      throw new Error(`Proxy returned ${proxyResponse.status}`);
    }

    let html = await proxyResponse.text();
    console.log('[Popup Content] Got HTML from proxy, size:', html.length);
    
    // Modify HTML to work better in popup and force content loading
    html = html.replace(
      '</head>',
      `<script>
        // Comprehensive environment spoofing
        Object.defineProperty(window, 'opener', { value: null, configurable: false });
        Object.defineProperty(window, 'parent', { value: window, configurable: false });
        Object.defineProperty(window.top, 'location', { value: window.location, configurable: false });
        
        // Spoof iframe detection
        Object.defineProperty(window, 'frameElement', { value: null, configurable: false });
        Object.defineProperty(window, 'frames', { value: window, configurable: false });
        Object.defineProperty(window, 'length', { value: 0, configurable: false });
        
        // Override popup detection methods
        const originalOpen = window.open;
        window.open = function() {
          console.log('[Netflix] Blocked popup attempt');
          return null;
        };
        
        // Force environment variables Netflix checks
        window.top = window;
        window.self = window;
        
        // Override Netflix's environment detection
        const originalDefineProperty = Object.defineProperty;
        Object.defineProperty = function(obj, prop, descriptor) {
          // Prevent Netflix from detecting our overrides
          if (prop === 'opener' || prop === 'parent' || prop === 'frameElement') {
            console.log('[Netflix] Blocked property definition for:', prop);
            return obj;
          }
          return originalDefineProperty.call(this, obj, prop, descriptor);
        };
        
        // Prevent navigation redirects
        const originalAssign = window.location.assign;
        const originalReplace = window.location.replace;
        
        window.location.assign = function(url) {
          console.log('[Netflix] Intercepted location.assign:', url);
          if (url.includes('login') || url.includes('clearcookies')) {
            console.log('[Netflix] Prevented redirect to login/clearcookies');
            return;
          }
          // Allow normal navigation within Netflix
          originalAssign.call(this, url);
        };
        
        window.location.replace = function(url) {
          console.log('[Netflix] Intercepted location.replace:', url);
          if (url.includes('login') || url.includes('clearcookies')) {
            console.log('[Netflix] Prevented redirect to login/clearcookies');
            return;
          }
          originalReplace.call(this, url);
        };
        
        // Override history methods
        const originalPushState = history.pushState;
        const originalReplaceState = history.replaceState;
        
        history.pushState = function(state, title, url) {
          if (url && (url.includes('login') || url.includes('clearcookies'))) {
            console.log('[Netflix] Blocked pushState to:', url);
            return;
          }
          return originalPushState.call(this, state, title, url);
        };
        
        history.replaceState = function(state, title, url) {
          if (url && (url.includes('login') || url.includes('clearcookies'))) {
            console.log('[Netflix] Blocked replaceState to:', url);
            return;
          }
          return originalReplaceState.call(this, state, title, url);
        };
        
        // Force Netflix to think it's in the main window
        const originalAddEventListener = window.addEventListener;
        window.addEventListener = function(type, listener, options) {
          if (type === 'message') {
            console.log('[Netflix] Intercepted message listener');
          }
          return originalAddEventListener.call(this, type, listener, options);
        };
        
        // Debug: Check what Netflix is seeing
        setTimeout(() => {
          console.log('[zkflix] Environment check:');
          console.log('- window === window.top:', window === window.top);
          console.log('- window === window.parent:', window === window.parent);
          console.log('- window.opener:', window.opener);
          console.log('- window.frameElement:', window.frameElement);
          
          // Force trigger Netflix initialization if needed
          if (window.netflix && window.netflix.reactContext) {
            console.log('[zkflix] Netflix context found');
          } else {
            console.log('[zkflix] No Netflix context, checking for initialization...');
            
            // Look for Netflix initialization functions
            const scripts = document.querySelectorAll('script');
            scripts.forEach(script => {
              if (script.textContent && script.textContent.includes('netflix')) {
                console.log('[zkflix] Found Netflix script');
              }
            });
          }
        }, 2000);
        
        console.log('[zkflix] Comprehensive popup content loaded with authentication');
      </script>
      </head>`
    );
    
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Frame-Options': 'ALLOWALL',
        'Content-Security-Policy': "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:;",
      }
    });
    
  } catch (error) {
    console.error('[Popup Content] Error:', error);
    
    return new Response(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Netflix Loading Error</title>
        <style>
          body { 
            background: #141414; 
            color: white; 
            font-family: Arial; 
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            margin: 0;
          }
          .error { text-align: center; max-width: 400px; }
          .error h1 { color: #e50914; }
        </style>
      </head>
      <body>
        <div class="error">
          <h1>Loading Error</h1>
          <p>${error instanceof Error ? error.message : 'Unknown error'}</p>
          <p>Could not load Netflix content in popup.</p>
        </div>
      </body>
      </html>
    `, {
      status: 500,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
}