'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, AlertCircle, CheckCircle, RefreshCw } from 'lucide-react';
import ProxyTest from './ProxyTest';
import TEEIntegration from './TEEIntegration';
import NetflixBypass from './NetflixBypass';
import NetflixPopup from './NetflixPopup';
import NetflixPopupDebug from './NetflixPopupDebug';
import CookieTest from './CookieTest';
import QueueManager from './QueueManager';

export default function NetflixWrapper() {
  const [swStatus, setSwStatus] = useState<'registering' | 'active' | 'error' | 'unsupported'>('registering');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isIframeLoaded, setIsIframeLoaded] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [interceptedRequests, setInterceptedRequests] = useState<string[]>([]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      registerServiceWorker();
    } else {
      setSwStatus('unsupported');
      setErrorMessage('Service Workers are not supported in this browser');
    }
  }, []);

  const registerServiceWorker = async () => {
    try {
      // First unregister any existing service workers to ensure clean state
      const existingRegistrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of existingRegistrations) {
        await registration.unregister();
        console.log('Unregistered existing service worker');
      }

      // Register new service worker
      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/'
      });

      console.log('Service Worker registration successful:', registration);

      // Wait for the service worker to be ready
      await navigator.serviceWorker.ready;
      console.log('Service Worker is ready');

      // Check if service worker is active
      if (registration.active) {
        setSwStatus('active');
      } else {
        // Wait for service worker to activate
        const waitForActivation = new Promise<void>((resolve) => {
          const checkState = () => {
            const sw = registration.installing || registration.waiting || registration.active;
            if (sw && sw.state === 'activated') {
              setSwStatus('active');
              resolve();
            }
          };

          // Check immediately
          checkState();

          // Listen for state changes
          if (registration.installing) {
            registration.installing.addEventListener('statechange', checkState);
          }
          if (registration.waiting) {
            registration.waiting.addEventListener('statechange', checkState);
          }
          
          // Also listen for update found
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            newWorker?.addEventListener('statechange', checkState);
          });
        });

        // Wait up to 5 seconds for activation
        await Promise.race([
          waitForActivation,
          new Promise((_, reject) => setTimeout(() => reject(new Error('Service worker activation timeout')), 5000))
        ]);
      }

      // Listen for messages from service worker
      navigator.serviceWorker.addEventListener('message', (event) => {
        console.log('Message from SW:', event.data);
        if (event.data.type === 'NETFLIX_REQUEST_INTERCEPTED') {
          setInterceptedRequests(prev => [...prev, event.data.url]);
        }
      });
      
      // Listen for navigation messages from iframe
      const handleIframeMessage = (event: MessageEvent) => {
        if (event.data.type === 'NETFLIX_NAVIGATION') {
          console.log('Navigation request from iframe:', event.data.path);
          // Reload iframe with new path
          const iframe = document.querySelector('iframe') as HTMLIFrameElement;
          if (iframe) {
            // Create new iframe src with the requested path
            const newSrc = `/api/netflix/iframe?path=${encodeURIComponent(event.data.path)}`;
            iframe.src = newSrc;
          }
        }
      };
      
      window.addEventListener('message', handleIframeMessage);
      
      // Cleanup
      return () => {
        window.removeEventListener('message', handleIframeMessage);
      };

      // Force page reload if service worker was updated
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });

    } catch (error) {
      console.error('Service Worker registration failed:', error);
      setSwStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to register service worker');
    }
  };

  const handleIframeLoad = () => {
    console.log('Netflix iframe loaded');
    setIsIframeLoaded(true);
  };

  const handleIframeError = () => {
    console.error('Netflix iframe failed to load');
    setErrorMessage('Failed to load Netflix. This may be due to security restrictions.');
  };

  const testServiceWorker = async () => {
    try {
      const response = await fetch('https://www.netflix.com');
      console.log('Test fetch response:', response);
      alert(`Service Worker Test: ${response.status} ${response.statusText}`);
    } catch (error) {
      console.error('Test fetch error:', error);
      alert(`Service Worker Test Error: ${error}`);
    }
  };

  const reloadServiceWorker = () => {
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Status Bar */}
      <div className="bg-card border-b p-4">
        <div className="container mx-auto">
          <div className="flex items-center justify-between mb-2">
            <h1 className="text-xl font-bold">zkflix</h1>
            <div className="flex items-center gap-2">
              {swStatus === 'registering' && (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-yellow-500" />
                  <span className="text-sm text-muted-foreground">Registering service worker...</span>
                </>
              )}
              {swStatus === 'active' && (
                <>
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="text-sm text-green-600">Service worker active</span>
                </>
              )}
              {swStatus === 'error' && (
                <>
                  <AlertCircle className="h-4 w-4 text-red-500" />
                  <span className="text-sm text-red-600">Service worker error</span>
                </>
              )}
              {swStatus === 'unsupported' && (
                <>
                  <AlertCircle className="h-4 w-4 text-orange-500" />
                  <span className="text-sm text-orange-600">Service workers not supported</span>
                </>
              )}
            </div>
          </div>
          
          {/* Debug Controls */}
          <div className="flex gap-2 mt-2">
            <Button
              onClick={() => setDebugMode(!debugMode)}
              variant="outline"
              size="sm"
            >
              {debugMode ? 'Hide' : 'Show'} Debug Info
            </Button>
            {/* <Button
              onClick={testServiceWorker}
              variant="outline"
              size="sm"
            >
              Test SW Fetch
            </Button> */}
            {/* <Button
              onClick={reloadServiceWorker}
              variant="outline"
              size="sm"
              className="gap-1"
            >
              <RefreshCw className="h-3 w-3" />
              Reload
            </Button> */}
          </div>
        </div>
      </div>

      {/* Debug Panel */}
      {debugMode && (
        <div className="container mx-auto mt-4 space-y-4">
          {/* <div className="bg-muted/50 border rounded-md p-4">
            <h3 className="font-semibold mb-2">Debug Information</h3>
            <div className="text-sm space-y-1">
              <p>Service Worker Status: <span className="font-mono">{swStatus}</span></p>
              <p>Iframe Loaded: <span className="font-mono">{isIframeLoaded ? 'Yes' : 'No'}</span></p>
              <p>Intercepted Requests: <span className="font-mono">{interceptedRequests.length}</span></p>
              {interceptedRequests.length > 0 && (
                <div className="mt-2">
                  <p className="font-semibold">Recent Intercepts:</p>
                  <ul className="list-disc list-inside text-xs">
                    {interceptedRequests.slice(-5).map((url, i) => (
                      <li key={i} className="truncate">{url}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div> */}
          {/* <ProxyTest /> */}
          <TEEIntegration />
          <QueueManager />
          {/* <CookieTest />
          <NetflixPopup />
          <NetflixPopupDebug /> */}
          {/* <NetflixBypass /> */}
        </div>
      )}

      {/* Error Message */}
      {errorMessage && (
        <div className="container mx-auto mt-4">
          <div className="bg-destructive/10 border border-destructive/20 rounded-md p-4">
            <p className="text-sm text-destructive">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Netflix iframe */}
      {swStatus === 'active' && (
        <div className="relative w-full h-[calc(100vh-73px)]">
          {!isIframeLoaded && (
            <div className="absolute inset-0 flex items-center justify-center bg-background">
              <div className="text-center">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
                <p className="text-muted-foreground">Loading Netflix...</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Note: Netflix may block iframe embedding
                </p>
              </div>
            </div>
          )}
          <iframe
            src="/api/netflix/iframe"
            className="w-full h-full border-0"
            onLoad={handleIframeLoad}
            onError={handleIframeError}
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms allow-modals allow-orientation-lock allow-pointer-lock allow-presentation allow-top-navigation"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}

      {/* Fallback for unsupported browsers */}
      {swStatus === 'unsupported' && (
        <div className="container mx-auto mt-8">
          <div className="max-w-md mx-auto text-center">
            <AlertCircle className="h-12 w-12 text-orange-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold mb-2">Browser Not Supported</h2>
            <p className="text-muted-foreground mb-4">
              Your browser does not support Service Workers, which are required for zkflix to work.
              Please try using a modern browser like Chrome, Firefox, or Edge.
            </p>
            <Button
              onClick={() => window.open('https://www.netflix.com', '_blank')}
              variant="outline"
            >
              Open Netflix in New Tab
            </Button>
          </div>
        </div>
      )}

      {/* POC Notice */}
      {/* {swStatus === 'active' && isIframeLoaded && (
        <div className="fixed bottom-4 right-4 max-w-sm bg-card border rounded-md p-3 shadow-lg">
          <p className="text-sm font-semibold mb-1">POC Status</p>
          <p className="text-xs text-muted-foreground">
            Service Worker is active. If you see a blank screen, Netflix is blocking the iframe.
            Check console for intercepted requests.
          </p>
        </div>
      )} */}
    </div>
  );
}