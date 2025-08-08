'use client';

import { useEffect } from 'react';

export default function ServiceWorkerManager() {
  useEffect(() => {
    if (typeof window === 'undefined' || !navigator.serviceWorker) return;

    // Handle messages from service worker
    const handleMessage = (event: MessageEvent) => {
      console.log('[App] Received message from SW:', event.data);
      
      // Service worker requesting session token
      if (event.data.type === 'REQUEST_SESSION_TOKEN') {
        const token = localStorage.getItem('zkflix_session_token');
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ token });
        }
      }
      
      // Service worker status updates
      if (event.data.type === 'SESSION_TOKEN_UPDATED') {
        console.log('[App] Session token updated in SW:', event.data.hasToken ? 'Yes' : 'No');
      }
    };

    // Add message listener
    navigator.serviceWorker.addEventListener('message', handleMessage);

    // Send token to service worker on page load if it exists
    const sendTokenToSW = () => {
      const token = localStorage.getItem('zkflix_session_token');
      if (token && navigator.serviceWorker.controller) {
        console.log('[App] Sending existing token to SW on load');
        navigator.serviceWorker.controller.postMessage({
          type: 'SET_SESSION_TOKEN',
          token: token,
        });
      }
    };

    // Wait for service worker to be ready
    if (navigator.serviceWorker.controller) {
      sendTokenToSW();
    } else {
      navigator.serviceWorker.ready.then(() => {
        sendTokenToSW();
      });
    }

    // Cleanup
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, []);

  // This component doesn't render anything
  return null;
}