'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function TestPopupPage() {
  const [popupWindow, setPopupWindow] = useState<Window | null>(null);

  const openSimplePopup = () => {
    const popup = window.open(
      'https://www.netflix.com',
      'netflix_test',
      'width=1200,height=800'
    );
    
    if (popup) {
      setPopupWindow(popup);
      
      // Monitor popup
      const checkInterval = setInterval(() => {
        if (popup.closed) {
          clearInterval(checkInterval);
          setPopupWindow(null);
          console.log('Popup closed');
        }
      }, 1000);
    } else {
      alert('Popup blocked!');
    }
  };

  const openWithAuth = () => {
    // First open to our domain
    const popup = window.open(
      '/netflix-popup',
      'netflix_auth',
      'width=1200,height=800'
    );
    
    if (popup) {
      setPopupWindow(popup);
    } else {
      alert('Popup blocked!');
    }
  };

  return (
    <div className="container mx-auto p-8">
      <Card className="max-w-md mx-auto">
        <CardHeader>
          <CardTitle>Popup Test</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="font-semibold mb-2">Test 1: Direct Netflix</h3>
            <Button onClick={openSimplePopup} variant="outline">
              Open Netflix Directly
            </Button>
            <p className="text-sm text-muted-foreground mt-2">
              Opens Netflix directly in popup (service worker should intercept)
            </p>
          </div>

          <div>
            <h3 className="font-semibold mb-2">Test 2: With Auth Route</h3>
            <Button onClick={openWithAuth} variant="outline">
              Open via Auth Route
            </Button>
            <p className="text-sm text-muted-foreground mt-2">
              Opens our route first, then redirects to Netflix
            </p>
          </div>

          {popupWindow && (
            <div className="bg-green-500/10 border border-green-500/20 rounded p-3">
              <p className="text-sm">✅ Popup is open</p>
              <Button 
                onClick={() => popupWindow.focus()} 
                size="sm" 
                className="mt-2"
              >
                Focus Popup
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}