'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trash2, RefreshCw } from 'lucide-react';

export default function SessionDebugger() {
  const [sessionInfo, setSessionInfo] = useState<any>({});

  const checkSession = () => {
    if (typeof window === 'undefined') return;

    const token = localStorage.getItem('zkflix_session_token');
    const sessionId = localStorage.getItem('zkflix_session_id');
    const expires = localStorage.getItem('zkflix_session_expires');

    setSessionInfo({
      hasToken: !!token,
      tokenPreview: token ? `${token.substring(0, 20)}...` : null,
      sessionId: sessionId || null,
      expires: expires ? new Date(parseInt(expires)).toLocaleString() : null,
      isExpired: expires ? parseInt(expires) < Date.now() : null,
    });
  };

  const clearSession = () => {
    localStorage.removeItem('zkflix_session_token');
    localStorage.removeItem('zkflix_session_id');
    localStorage.removeItem('zkflix_session_expires');
    
    // Clear service worker cache
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CLEAR_SESSION_TOKEN',
      });
    }
    
    checkSession();
  };

  useEffect(() => {
    checkSession();
  }, []);

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-sm">Session Debug Info</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="text-xs space-y-1">
          <div className="flex justify-between">
            <span>Has Token:</span>
            <span className={sessionInfo.hasToken ? 'text-green-600' : 'text-red-600'}>
              {sessionInfo.hasToken ? 'Yes' : 'No'}
            </span>
          </div>
          {sessionInfo.hasToken && (
            <>
              <div className="flex justify-between">
                <span>Token:</span>
                <span className="font-mono text-xs">{sessionInfo.tokenPreview}</span>
              </div>
              <div className="flex justify-between">
                <span>Session ID:</span>
                <span className="font-mono text-xs">{sessionInfo.sessionId?.substring(0, 12)}...</span>
              </div>
              <div className="flex justify-between">
                <span>Expires:</span>
                <span className="text-xs">{sessionInfo.expires}</span>
              </div>
              <div className="flex justify-between">
                <span>Status:</span>
                <span className={sessionInfo.isExpired ? 'text-red-600' : 'text-green-600'}>
                  {sessionInfo.isExpired ? 'Expired' : 'Valid'}
                </span>
              </div>
            </>
          )}
        </div>
        
        <div className="flex gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={checkSession}
            className="flex-1"
          >
            <RefreshCw className="h-3 w-3 mr-1" />
            Refresh
          </Button>
          {sessionInfo.hasToken && (
            <Button
              variant="destructive"
              size="sm"
              onClick={clearSession}
              className="flex-1"
            >
              <Trash2 className="h-3 w-3 mr-1" />
              Clear
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}