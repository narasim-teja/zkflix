'use client';

import { useEffect, useState } from 'react';

export default function NetflixPopupPage() {
  const [status, setStatus] = useState('initializing');

  useEffect(() => {
    const initializeAndRedirect = async () => {
      setStatus('checking-service-worker');
      
      // Ensure service worker is registered
      if ('serviceWorker' in navigator) {
        try {
          // Check if already registered
          let registration = await navigator.serviceWorker.getRegistration();
          
          if (!registration) {
            console.log('[Popup] No service worker found, registering...');
            registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
            console.log('[Popup] Service worker registered');
          }
          
          await navigator.serviceWorker.ready;
          console.log('[Popup] Service worker is ready:', registration);
          setStatus('service-worker-ready');
          
          // Get session token from URL or cookie
          const urlParams = new URLSearchParams(window.location.search);
          let sessionToken = urlParams.get('token');
          
          if (!sessionToken) {
            sessionToken = document.cookie.match(/tee_session_token=([^;]+)/)?.[1] || null;
          }
          
          console.log('[Popup] Session token found:', !!sessionToken);
          
          // Set cookie in popup context
          if (sessionToken) {
            document.cookie = `tee_session_token=${sessionToken}; path=/; max-age=${24 * 60 * 60}; SameSite=Strict`;
            console.log('[Popup] Set session cookie in popup context');
          }
          
          if (sessionToken && navigator.serviceWorker.controller) {
            // Send token to service worker
            navigator.serviceWorker.controller.postMessage({
              type: 'SET_SESSION_TOKEN',
              token: sessionToken
            });
            console.log('[Popup] Sent token to service worker');
            setStatus('token-sent');
          }
          
          // Wait a bit to ensure token is set
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          setStatus('redirecting');
          
          // First make a test request to ensure service worker is intercepting
          try {
            const testResponse = await fetch('https://www.netflix.com/api/ftl/probe');
            console.log('[Popup] Test request to Netflix:', testResponse.status);
          } catch (e) {
            console.log('[Popup] Test request completed (error expected)');
          }
          
          // Load Netflix content through our special popup endpoint
          // This serves the content directly without popup detection
          setStatus('loading-netflix');
          
          // Redirect to our popup content endpoint
          window.location.href = '/api/netflix/popup-content?path=/browse';
        } catch (error) {
          console.error('[Popup] Service worker error:', error);
          setStatus('error');
        }
      } else {
        console.error('[Popup] Service workers not supported');
        setStatus('unsupported');
        // Still try to redirect
        window.location.href = 'https://www.netflix.com/browse';
      }
    };

    initializeAndRedirect();
  }, []);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      background: '#141414',
      color: 'white',
      fontFamily: 'Arial, sans-serif'
    }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{
          border: '3px solid rgba(255,255,255,0.1)',
          borderRadius: '50%',
          borderTop: '3px solid #e50914',
          width: '50px',
          height: '50px',
          animation: 'spin 1s linear infinite',
          margin: '0 auto 20px'
        }} />
        <h2>Redirecting to Netflix...</h2>
        <p>Status: {status}</p>
        <p className="text-sm" style={{ opacity: 0.7, marginTop: '10px' }}>
          {status === 'checking-service-worker' && 'Checking service worker...'}
          {status === 'service-worker-ready' && 'Service worker ready!'}
          {status === 'token-sent' && 'Authentication configured'}
          {status === 'redirecting' && 'Preparing Netflix...'}
          {status === 'loading-netflix' && 'Loading Netflix content...'}
          {status === 'error' && 'Error initializing...'}
        </p>
      </div>
      <style jsx>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}