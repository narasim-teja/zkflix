'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, CheckCircle, Loader2, LogOut, User } from 'lucide-react';

interface TEESession {
  sessionId: string;
  token: string;
  expiresAt: number;
}

export default function TEEIntegration() {
  const [userId, setUserId] = useState('');
  const [session, setSession] = useState<TEESession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [teeStatus, setTeeStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  const TEE_BACKEND_URL = process.env.NEXT_PUBLIC_TEE_BACKEND_URL || 'http://localhost:3001';

  useEffect(() => {
    // Check TEE backend status
    checkTEEStatus();
    
    // Load saved session from localStorage
    const savedSession = localStorage.getItem('tee_session');
    if (savedSession) {
      const parsedSession = JSON.parse(savedSession);
      if (parsedSession.expiresAt > Date.now()) {
        setSession(parsedSession);
        setUserId(parsedSession.userId || '');
        
        // Restore session token cookie
        document.cookie = `tee_session_token=${parsedSession.token}; path=/; max-age=${24 * 60 * 60}; SameSite=Strict`;
        
        // Notify service worker
        notifyServiceWorker(parsedSession.token);
      } else {
        localStorage.removeItem('tee_session');
        document.cookie = 'tee_session_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
      }
    }

    // Listen for service worker messages
    navigator.serviceWorker?.addEventListener('message', handleServiceWorkerMessage);
    
    return () => {
      navigator.serviceWorker?.removeEventListener('message', handleServiceWorkerMessage);
    };
  }, []);

  const handleServiceWorkerMessage = (event: MessageEvent) => {
    if (event.data.type === 'GET_SESSION_TOKEN' && event.ports[0]) {
      event.ports[0].postMessage({ sessionToken: session?.token || null });
    }
  };

  const checkTEEStatus = async () => {
    try {
      const response = await fetch(`${TEE_BACKEND_URL}/health`);
      setTeeStatus(response.ok ? 'online' : 'offline');
    } catch {
      setTeeStatus('offline');
    }
  };

  const notifyServiceWorker = async (token: string | null) => {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: token ? 'SET_SESSION_TOKEN' : 'CLEAR_SESSION_TOKEN',
        token
      });
    }
  };

  const createSession = async () => {
    if (!userId.trim()) {
      setError('Please enter a user ID');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${TEE_BACKEND_URL}/api/tee/auth/session/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userId.trim() })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create session');
      }

      const newSession: TEESession = {
        sessionId: data.sessionId,
        token: data.token,
        expiresAt: data.expiresAt
      };

      setSession(newSession);
      localStorage.setItem('tee_session', JSON.stringify({ ...newSession, userId }));
      
      // Set session token as cookie for iframe access
      document.cookie = `tee_session_token=${newSession.token}; path=/; max-age=${24 * 60 * 60}; SameSite=Strict`;
      
      notifyServiceWorker(newSession.token);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create session');
    } finally {
      setLoading(false);
    }
  };

  const endSession = async () => {
    if (!session) return;

    setLoading(true);
    
    try {
      await fetch(`${TEE_BACKEND_URL}/api/tee/auth/session/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.sessionId })
      });
    } catch (err) {
      console.error('Failed to end session:', err);
    }

    setSession(null);
    localStorage.removeItem('tee_session');
    
    // Remove session token cookie
    document.cookie = 'tee_session_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    
    notifyServiceWorker(null);
    setLoading(false);
  };

  const getRemainingTime = () => {
    if (!session) return '';
    const remaining = session.expiresAt - Date.now();
    if (remaining <= 0) return 'Expired';
    
    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m remaining`;
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          TEE Authentication
          <div className="flex items-center gap-2 text-sm">
            {teeStatus === 'checking' && <Loader2 className="h-4 w-4 animate-spin" />}
            {teeStatus === 'online' && <CheckCircle className="h-4 w-4 text-green-500" />}
            {teeStatus === 'offline' && <AlertCircle className="h-4 w-4 text-red-500" />}
            <span className="text-muted-foreground">
              TEE {teeStatus}
            </span>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!session ? (
          <>
            <div className="space-y-2">
              <label className="text-sm font-medium">User ID</label>
              <Input
                placeholder="Enter your user ID"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={loading || teeStatus === 'offline'}
              />
            </div>
            
            {error && (
              <div className="text-sm text-red-500 flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                {error}
              </div>
            )}
            
            <Button
              onClick={createSession}
              disabled={loading || teeStatus === 'offline'}
              className="w-full"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating Session...
                </>
              ) : (
                <>
                  <User className="h-4 w-4 mr-2" />
                  Create Netflix Session
                </>
              )}
            </Button>
            
            {teeStatus === 'offline' && (
              <p className="text-sm text-muted-foreground text-center">
                TEE backend is offline. Please ensure it&apos;s running at {TEE_BACKEND_URL}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-green-500/10 rounded-md">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-green-500" />
                  <span className="font-medium">Session Active</span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {getRemainingTime()}
                </span>
              </div>
              
              <div className="space-y-1 text-sm">
                <p><span className="font-medium">User ID:</span> {userId}</p>
                <p><span className="font-medium">Session ID:</span> {session.sessionId}</p>
              </div>
            </div>
            
            <Button
              onClick={endSession}
              variant="outline"
              disabled={loading}
              className="w-full"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Ending Session...
                </>
              ) : (
                <>
                  <LogOut className="h-4 w-4 mr-2" />
                  End Session
                </>
              )}
            </Button>
            
            <p className="text-xs text-muted-foreground text-center">
              Netflix content will now be authenticated with your session
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}