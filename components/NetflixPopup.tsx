'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ExternalLink, X, Monitor, Loader2 } from 'lucide-react';
import { PopupManager } from '@/lib/popup-manager';

interface PopupState {
  isOpen: boolean;
  window: Window | null;
  status: 'closed' | 'opening' | 'open' | 'authenticated';
}

export default function NetflixPopup() {
  const [popupState, setPopupState] = useState<PopupState>({
    isOpen: false,
    window: null,
    status: 'closed'
  });
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const popupManager = useRef<PopupManager | null>(null);

  useEffect(() => {
    // Get session token from cookie
    const token = document.cookie.match(/tee_session_token=([^;]+)/)?.[1];
    setSessionToken(token || null);

    // Initialize popup manager
    popupManager.current = new PopupManager();

    return () => {
      popupManager.current?.destroy();
    };
  }, []);

  const openNetflixPopup = async () => {
    if (!sessionToken) {
      alert('Please create a TEE session first');
      return;
    }

    if (!popupManager.current) {
      popupManager.current = new PopupManager();
    }

    setPopupState({ isOpen: true, window: null, status: 'opening' });

    try {
      // Pass the session token via URL parameter
      const popupUrl = `/netflix-popup?token=${encodeURIComponent(sessionToken)}`;
      const popup = popupManager.current.open(popupUrl, {
        width: 1400,
        height: 800,
        onClose: () => {
          handlePopupClosed();
        },
        onMessage: (data) => {
          if (data.type === 'NETFLIX_LOADED') {
            setPopupState(prev => ({ ...prev, status: 'authenticated' }));
          }
        }
      });

      setPopupState({ isOpen: true, window: popup, status: 'open' });
    } catch (error) {
      alert('Popup blocked! Please allow popups for this site.');
      setPopupState({ isOpen: false, window: null, status: 'closed' });
    }
  };

  const handlePopupClosed = () => {
    console.log('Netflix popup closed');
    setPopupState({ isOpen: false, window: null, status: 'closed' });
  };

  const closePopup = () => {
    popupManager.current?.close();
  };

  const focusPopup = () => {
    popupManager.current?.focus();
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          Netflix Popup Mode
          <ExternalLink className="h-5 w-5 text-muted-foreground" />
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-sm text-muted-foreground">
          <p>This approach opens Netflix in a controlled popup window where:</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>Service worker still intercepts requests</li>
            <li>TEE authentication is maintained</li>
            <li>No iframe detection issues</li>
            <li>Netflix loads normally</li>
          </ul>
        </div>

        {!sessionToken ? (
          <div className="bg-orange-500/10 border border-orange-500/20 rounded-md p-3">
            <p className="text-sm">Please create a TEE session first using the TEE Integration panel above.</p>
          </div>
        ) : (
          <div className="bg-green-500/10 border border-green-500/20 rounded-md p-3">
            <p className="text-sm">✅ TEE session active</p>
          </div>
        )}

        {popupState.isOpen ? (
          <>
            <div className="flex gap-2">
              <Button
                onClick={focusPopup}
                variant="outline"
                className="flex-1"
              >
                <Monitor className="h-4 w-4 mr-2" />
                Focus Netflix Window
              </Button>
              <Button
                onClick={closePopup}
                variant="outline"
                size="icon"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            
            <div className="text-center text-sm text-muted-foreground">
              <p>Status: {popupState.status}</p>
              {popupState.status === 'authenticated' && (
                <p className="text-green-500 mt-1">Netflix is loaded with your session!</p>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <Button
              onClick={openNetflixPopup}
              disabled={!sessionToken}
              className="w-full"
            >
              {!sessionToken ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 opacity-50" />
                  Create TEE Session First
                </>
              ) : (
                <>
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Open Netflix in Popup
                </>
              )}
            </Button>
            
            <Button
              onClick={() => window.open('/api/netflix/extract-content?path=/browse', '_blank')}
              disabled={!sessionToken}
              variant="outline"
              className="w-full"
            >
              Show Extracted Content
            </Button>
            
            <Button
              onClick={() => window.open('/api/netflix/working-demo', '_blank')}
              disabled={!sessionToken}
              variant="default"
              className="w-full bg-green-600 hover:bg-green-700"
            >
              ✨ View Working Demo
            </Button>
          </div>
        )}

        <div className="text-xs text-muted-foreground text-center">
          Note: Make sure popups are allowed for this site
        </div>
      </CardContent>
    </Card>
  );
}