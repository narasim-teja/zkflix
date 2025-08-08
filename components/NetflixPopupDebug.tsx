'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react';

export default function NetflixPopupDebug() {
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [debugInfo, setDebugInfo] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Get session token from cookie
    const token = document.cookie.match(/tee_session_token=([^;]+)/)?.[1];
    setSessionToken(token || null);
  }, []);

  const checkCookies = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/debug/tee-cookies');
      const data = await response.json();
      setDebugInfo(data);
    } catch (error) {
      setDebugInfo({ error: error instanceof Error ? error.message : 'Failed to fetch debug info' });
    } finally {
      setLoading(false);
    }
  };

  const openNetflixWithDebugging = () => {
    // First check cookies
    checkCookies();
    
    // Open popup with debugging
    const popup = window.open('', 'netflix_debug', 'width=1200,height=800');
    
    if (!popup) {
      alert('Popup blocked!');
      return;
    }
    
    // Write debug info to popup
    popup.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Netflix Debug</title>
        <style>
          body { 
            background: #141414; 
            color: white; 
            font-family: monospace; 
            padding: 20px;
          }
          .section { 
            margin: 20px 0; 
            padding: 15px; 
            background: #222; 
            border-radius: 5px;
          }
          .success { color: #4ade80; }
          .error { color: #ef4444; }
          button {
            background: #e50914;
            color: white;
            border: none;
            padding: 10px 20px;
            font-size: 16px;
            border-radius: 4px;
            cursor: pointer;
            margin: 10px 0;
          }
          button:hover { background: #f40612; }
        </style>
      </head>
      <body>
        <h1>Netflix Loading Debug</h1>
        
        <div class="section">
          <h2>1. Service Worker Check</h2>
          <div id="sw-status">Checking...</div>
        </div>
        
        <div class="section">
          <h2>2. Session Token</h2>
          <div id="token-status">Checking...</div>
        </div>
        
        <div class="section">
          <h2>3. TEE Cookies</h2>
          <div id="cookie-status">Checking...</div>
        </div>
        
        <div class="section">
          <h2>4. Netflix Test</h2>
          <button onclick="testNetflix()">Test Netflix API</button>
          <div id="netflix-test"></div>
        </div>
        
        <button onclick="proceedToNetflix()">Proceed to Netflix</button>
        
        <script>
          const sessionToken = '${sessionToken || ''}';
          
          // Check service worker
          async function checkServiceWorker() {
            const swStatus = document.getElementById('sw-status');
            if ('serviceWorker' in navigator) {
              try {
                const reg = await navigator.serviceWorker.ready;
                swStatus.innerHTML = '<span class="success">✓ Service Worker Ready</span>';
                
                // Send token to SW
                if (sessionToken && navigator.serviceWorker.controller) {
                  navigator.serviceWorker.controller.postMessage({
                    type: 'SET_SESSION_TOKEN',
                    token: sessionToken
                  });
                  swStatus.innerHTML += '<br><span class="success">✓ Token sent to Service Worker</span>';
                }
              } catch (e) {
                swStatus.innerHTML = '<span class="error">✗ Service Worker Error: ' + e.message + '</span>';
              }
            } else {
              swStatus.innerHTML = '<span class="error">✗ Service Workers not supported</span>';
            }
          }
          
          // Check token
          function checkToken() {
            const tokenStatus = document.getElementById('token-status');
            if (sessionToken) {
              tokenStatus.innerHTML = '<span class="success">✓ Token found: ' + sessionToken.substring(0, 20) + '...</span>';
            } else {
              tokenStatus.innerHTML = '<span class="error">✗ No session token found</span>';
            }
          }
          
          // Check cookies from TEE
          async function checkCookies() {
            const cookieStatus = document.getElementById('cookie-status');
            try {
              const response = await fetch('/api/debug/tee-cookies');
              const data = await response.json();
              
              if (data.cookies.hasCookieHeader) {
                cookieStatus.innerHTML = '<span class="success">✓ TEE Cookies available (' + data.cookies.cookieLength + ' bytes)</span>';
              } else {
                cookieStatus.innerHTML = '<span class="error">✗ No TEE cookies: ' + (data.error || 'Unknown error') + '</span>';
              }
              
              console.log('Cookie debug:', data);
            } catch (e) {
              cookieStatus.innerHTML = '<span class="error">✗ Failed to check cookies: ' + e.message + '</span>';
            }
          }
          
          // Test Netflix API
          async function testNetflix() {
            const testDiv = document.getElementById('netflix-test');
            testDiv.innerHTML = 'Testing...';
            
            try {
              const response = await fetch('https://www.netflix.com/api/ftl/probe');
              testDiv.innerHTML = '<span class="success">✓ Netflix API responded: ' + response.status + '</span>';
            } catch (e) {
              testDiv.innerHTML = '<span class="error">✗ Netflix API error: ' + e.message + '</span>';
            }
          }
          
          // Proceed to Netflix
          function proceedToNetflix() {
            window.location.href = 'https://www.netflix.com/browse';
          }
          
          // Run checks
          checkServiceWorker();
          checkToken();
          checkCookies();
        </script>
      </body>
      </html>
    `);
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Netflix Popup Debug</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            {sessionToken ? (
              <>
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span className="text-sm">Session token found</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-4 w-4 text-red-500" />
                <span className="text-sm">No session token</span>
              </>
            )}
          </div>
        </div>

        <Button
          onClick={checkCookies}
          disabled={loading}
          variant="outline"
          className="w-full"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Checking...
            </>
          ) : (
            'Check TEE Cookies'
          )}
        </Button>

        {debugInfo && (
          <div className="bg-muted/50 rounded p-3 text-xs font-mono">
            <pre>{JSON.stringify(debugInfo, null, 2)}</pre>
          </div>
        )}

        <Button
          onClick={openNetflixWithDebugging}
          disabled={!sessionToken}
          className="w-full"
        >
          Open Debug Popup
        </Button>

        <p className="text-xs text-muted-foreground text-center">
          This will open a popup with step-by-step debugging
        </p>
      </CardContent>
    </Card>
  );
}