// Service worker to handle Netflix iframe embedding and request interception
// Version: 4.1 - TEE integration + Popup support
const CACHE_NAME = 'zkflix-v4';
const NETFLIX_DOMAINS = ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxext.com'];
const PROXY_ENDPOINT = '/api/netflix/proxy';

console.log('[SW] Service Worker version 4.1 loading (with popup support)...');

// Store session token
let sessionToken = null;

// Simple storage using Cache API
const tokenStorage = {
  async get() {
    try {
      const cache = await caches.open('token-cache');
      const response = await cache.match('session-token');
      if (response) {
        const data = await response.json();
        return data.token;
      }
    } catch (e) {
      console.error('[SW] Error reading token from cache:', e);
    }
    return null;
  },
  
  async set(token) {
    try {
      const cache = await caches.open('token-cache');
      await cache.put('session-token', new Response(JSON.stringify({ token }), {
        headers: { 'Content-Type': 'application/json' }
      }));
    } catch (e) {
      console.error('[SW] Error storing token in cache:', e);
    }
  },
  
  async clear() {
    try {
      await caches.delete('token-cache');
    } catch (e) {
      console.error('[SW] Error clearing token cache:', e);
    }
  }
};

// Function to get session token
async function getSessionToken() {
  // First check memory
  if (sessionToken) {
    console.log('[SW] Using memory-cached session token');
    return sessionToken;
  }
  
  // Then check persistent storage
  const storedToken = await tokenStorage.get();
  if (storedToken) {
    console.log('[SW] Using persisted session token');
    sessionToken = storedToken;
    return sessionToken;
  }
  
  // Try to sync with localStorage from main app
  try {
    const clients = await self.clients.matchAll();
    if (clients.length > 0) {
      // Ask the main app for the token
      const messageChannel = new MessageChannel();
      return new Promise((resolve) => {
        messageChannel.port1.onmessage = (event) => {
          if (event.data.token) {
            console.log('[SW] Received token from main app');
            sessionToken = event.data.token;
            tokenStorage.set(sessionToken);
            resolve(sessionToken);
          } else {
            resolve(null);
          }
        };
        clients[0].postMessage({
          type: 'REQUEST_SESSION_TOKEN'
        }, [messageChannel.port2]);
        
        // Timeout after 1 second
        setTimeout(() => resolve(null), 1000);
      });
    }
  } catch (e) {
    console.error('[SW] Error syncing token with main app:', e);
  }
  
  console.log('[SW] No token found in cache or storage');
  return null;
}

self.addEventListener('install', () => {
  console.log('[SW] Installing service worker v4.0...');
  // Force the waiting service worker to become the active service worker
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  event.waitUntil(
    // Claim all clients immediately
    clients.claim().then(() => {
      console.log('[SW] Service worker activated and claimed clients');
    })
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  // Special handling for our iframe endpoint
  if (url.pathname === '/api/netflix/iframe') {
    console.log('[SW] Allowing iframe endpoint to pass through');
    return; // Let it pass through normally
  }
  
  // Check if the request is for Netflix or related domains
  const isNetflixRequest = NETFLIX_DOMAINS.some(domain => url.hostname.includes(domain));
  
  if (isNetflixRequest) {
    console.log('[SW] Intercepting Netflix request:', url.href);
    console.log('[SW] Request mode:', event.request.mode);
    console.log('[SW] Request destination:', event.request.destination);
    console.log('[SW] Request referrer:', event.request.referrer);
    
    // Notify all clients about the intercepted request
    self.clients.matchAll().then(clients => {
      clients.forEach(client => {
        client.postMessage({
          type: 'NETFLIX_REQUEST_INTERCEPTED',
          url: url.href,
          mode: event.request.mode,
          destination: event.request.destination
        });
      });
    });
    
    event.respondWith(
      handleNetflixRequest(event.request)
        .then(response => {
          console.log('[SW] Netflix response status:', response.status);
          return response;
        })
        .catch(error => {
          console.error('[SW] Netflix fetch error:', error);
          // Return a custom HTML page for Netflix requests that fail
          return new Response(`
            <!DOCTYPE html>
            <html>
              <head>
                <title>Netflix Loading Error</title>
                <style>
                  body {
                    background: #141414;
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    height: 100vh;
                    margin: 0;
                    font-family: Arial, sans-serif;
                  }
                  .error {
                    text-align: center;
                    padding: 20px;
                  }
                  .error h1 {
                    color: #e50914;
                  }
                  .error p {
                    margin: 10px 0;
                  }
                  .error code {
                    background: #333;
                    padding: 2px 5px;
                    border-radius: 3px;
                    font-size: 0.9em;
                  }
                </style>
              </head>
              <body>
                <div class="error">
                  <h1>Netflix Loading Error</h1>
                  <p>Failed to load Netflix content through the proxy.</p>
                  <p>Error: <code>${error.message || 'Unknown error'}</code></p>
                  <p style="margin-top: 20px; font-size: 0.9em; opacity: 0.8;">
                    This is expected behavior for the POC. Full implementation requires TEE backend.
                  </p>
                </div>
              </body>
            </html>
          `, {
            status: 200,
            headers: {
              'Content-Type': 'text/html',
              'X-Frame-Options': 'ALLOWALL'
            }
          });
        })
    );
  }
});

async function handleNetflixRequest(request) {
  try {
    console.log('[SW] Routing Netflix request through proxy...');
    
    // Get the origin of the service worker's scope
    const swOrigin = self.location.origin;
    const proxyUrl = `${swOrigin}${PROXY_ENDPOINT}`;
    
    // Try to get session token from client
    const sessionToken = await getSessionToken();
    console.log('[SW] Session token for request:', sessionToken ? 'Found' : 'Not found');
    
    // Prepare the request data for the proxy
    const requestData = {
      url: request.url,
      method: request.method,
      headers: Object.fromEntries(request.headers.entries()),
      sessionToken: sessionToken || null,
    };
    
    // Include body for non-GET requests
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      try {
        requestData.body = await request.text();
      } catch (e) {
        console.warn('[SW] Could not read request body:', e);
      }
    }
    
    console.log('[SW] Sending to proxy:', proxyUrl);
    
    // Make request to our proxy endpoint
    const proxyResponse = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestData)
    });
    
    // Clone the response before reading it
    const responseClone = proxyResponse.clone();
    
    // Check if proxy returned a redirect
    if (proxyResponse.ok) {
      const contentType = proxyResponse.headers.get('content-type');
      
      if (contentType && contentType.includes('application/json')) {
        try {
          // Check if it's a redirect response using the clone
          const data = await responseClone.json();
          if (data.redirect && data.location) {
            console.log('[SW] Proxy indicated redirect to:', data.location);
            // Create a redirect response
            return Response.redirect(data.location, data.status || 302);
          }
        } catch (e) {
          // Not JSON or parsing failed, continue with original response
        }
      }
    }
    
    // console.log('[SW] Proxy response status:', proxyResponse.status);
    // console.log('[SW] Proxy response headers:', [...proxyResponse.headers.entries()]);
    
    // Return the original proxy response (not the clone)
    return proxyResponse;
    
  } catch (error) {
    console.error('[SW] Error in handleNetflixRequest:', error);
    throw error;
  }
}

// Message handler for communication with the main app
self.addEventListener('message', (event) => {
  console.log('[SW] Received message:', event.data);
  
  if (event.data.type === 'CHECK_STATUS') {
    event.ports[0].postMessage({
      type: 'STATUS_RESPONSE',
      active: true,
      version: CACHE_NAME
    });
  }
  
  // Handle session token updates
  if (event.data.type === 'SET_SESSION_TOKEN') {
    sessionToken = event.data.token;
    console.log('[SW] Session token updated, token exists:', !!sessionToken);
    
    // Persist the token
    tokenStorage.set(sessionToken).then(() => {
      console.log('[SW] Token persisted to storage');
    });
    
    // Notify all clients about the update
    self.clients.matchAll().then(clients => {
      clients.forEach(client => {
        client.postMessage({
          type: 'SESSION_TOKEN_UPDATED',
          hasToken: !!sessionToken
        });
      });
    });
  }
  
  // Clear session token
  if (event.data.type === 'CLEAR_SESSION_TOKEN') {
    sessionToken = null;
    tokenStorage.clear().then(() => {
      console.log('[SW] Session token cleared from storage');
    });
  }
});