'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function CookieTest() {
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const testTEECookies = async () => {
    setLoading(true);
    try {
      // Get session token
      const sessionToken = document.cookie.match(/tee_session_token=([^;]+)/)?.[1];
      if (!sessionToken) {
        setResult({ error: 'No session token found' });
        return;
      }

      // Test direct TEE endpoint
      const directResponse = await fetch('http://localhost:3001/api/tee/proxy/cookies/www.netflix.com', {
        headers: {
          'Authorization': `Bearer ${sessionToken}`
        }
      });

      const directResult = {
        status: directResponse.status,
        ok: directResponse.ok,
        data: directResponse.ok ? await directResponse.json() : await directResponse.text()
      };

      // Test through our proxy
      const proxyResponse = await fetch('/api/netflix/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'https://www.netflix.com/browse',
          method: 'GET',
          headers: {},
          sessionToken: sessionToken
        })
      });

      const proxyResult = {
        status: proxyResponse.status,
        ok: proxyResponse.ok,
        headers: Object.fromEntries(proxyResponse.headers.entries())
      };

      setResult({
        sessionToken: sessionToken.substring(0, 30) + '...',
        directTEE: directResult,
        proxy: proxyResult
      });

    } catch (error) {
      setResult({ error: error instanceof Error ? error.message : 'Unknown error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle>Cookie Test</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button onClick={testTEECookies} disabled={loading}>
          {loading ? 'Testing...' : 'Test TEE Cookies'}
        </Button>

        {result && (
          <div className="bg-muted/50 rounded p-4">
            <pre className="text-xs overflow-x-auto">
              {JSON.stringify(result, null, 2)}
            </pre>
          </div>
        )}

        <div className="text-sm text-muted-foreground">
          <p>This will:</p>
          <ul className="list-disc list-inside ml-4">
            <li>Test direct connection to TEE backend</li>
            <li>Test proxy with session token</li>
            <li>Show exactly what cookies are returned</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}