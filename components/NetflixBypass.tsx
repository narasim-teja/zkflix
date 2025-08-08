'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ExternalLink, AlertCircle } from 'lucide-react';

export default function NetflixBypass() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Record<string, any>>({});

  const approaches = [
    {
      id: 'ssr',
      name: 'Server-Side Rendering',
      description: 'Fetch Netflix content server-side and render it',
      action: async () => {
        window.open('/api/netflix/ssr', '_blank');
        return { status: 'opened', message: 'Check the new tab for SSR results' };
      }
    },
    {
      id: 'embed',
      name: 'Direct Embed with Modified Headers',
      description: 'Embed Netflix directly with all security headers removed',
      action: async () => {
        const iframe = document.createElement('iframe');
        iframe.src = '/api/netflix/iframe?path=/browse&embed=true';
        iframe.style.width = '100%';
        iframe.style.height = '600px';
        iframe.style.border = 'none';
        
        const container = document.getElementById('embed-container');
        if (container) {
          container.innerHTML = '';
          container.appendChild(iframe);
        }
        
        return { status: 'embedded', message: 'Check the embed below' };
      }
    },
    {
      id: 'proxy-fetch',
      name: 'Proxy API Calls',
      description: 'Intercept and proxy Netflix API calls to fetch data',
      action: async () => {
        const response = await fetch('/api/netflix/proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: 'https://www.netflix.com/api/ftl/probe',
            method: 'GET',
            headers: {},
            sessionToken: document.cookie.match(/tee_session_token=([^;]+)/)?.[1]
          })
        });
        
        const data = await response.text();
        return { 
          status: response.ok ? 'success' : 'failed',
          message: `Response: ${response.status}`,
          data: data.substring(0, 200)
        };
      }
    },
    {
      id: 'tee-direct',
      name: 'TEE Direct Proxy',
      description: 'Use TEE backend to fetch content with full authentication',
      action: async () => {
        const token = document.cookie.match(/tee_session_token=([^;]+)/)?.[1];
        if (!token) {
          return { status: 'error', message: 'No TEE session token found' };
        }
        
        const response = await fetch('http://localhost:3001/api/tee/proxy', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            url: 'https://www.netflix.com/browse',
            method: 'GET'
          })
        });
        
        if (response.ok) {
          const data = await response.json();
          return {
            status: 'success',
            message: 'TEE proxy successful',
            htmlLength: data.html?.length || 0,
            containsContent: data.html?.includes('billboard') || false
          };
        } else {
          return { status: 'error', message: `TEE proxy failed: ${response.status}` };
        }
      }
    },
    {
      id: 'extension',
      name: 'Browser Extension Approach',
      description: 'Instructions for creating a browser extension',
      action: async () => {
        return {
          status: 'info',
          message: 'Browser Extension Approach',
          details: `
            A browser extension would have more permissions and could:
            1. Inject scripts directly into Netflix pages
            2. Modify headers at the browser level
            3. Access cross-origin content
            4. Store and manage cookies natively
            
            This would be the most reliable approach for a decentralized Netflix wrapper.
          `
        };
      }
    }
  ];

  const runApproach = async (approach: typeof approaches[0]) => {
    setLoading(true);
    try {
      const result = await approach.action();
      setResults(prev => ({ ...prev, [approach.id]: result }));
    } catch (error) {
      setResults(prev => ({ 
        ...prev, 
        [approach.id]: { 
          status: 'error', 
          message: error instanceof Error ? error.message : 'Unknown error' 
        }
      }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Netflix Content Loading Approaches</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-orange-500/10 border border-orange-500/20 rounded-md p-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-5 w-5 text-orange-500 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Educational Purpose Only</p>
              <p className="text-muted-foreground">
                These approaches demonstrate various technical methods for content access. 
                They are for educational purposes to understand web security and content protection.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {approaches.map(approach => (
            <div key={approach.id} className="border rounded-md p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h3 className="font-semibold">{approach.name}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{approach.description}</p>
                </div>
                <Button
                  onClick={() => runApproach(approach)}
                  disabled={loading}
                  size="sm"
                  variant="outline"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Try'}
                </Button>
              </div>
              
              {results[approach.id] && (
                <div className="mt-3 text-sm bg-muted/50 rounded p-3">
                  <p className="font-medium">Status: {results[approach.id].status}</p>
                  <p>{results[approach.id].message}</p>
                  {results[approach.id].details && (
                    <pre className="mt-2 whitespace-pre-wrap text-xs">{results[approach.id].details}</pre>
                  )}
                  {results[approach.id].data && (
                    <pre className="mt-2 text-xs overflow-x-auto">{results[approach.id].data}</pre>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div id="embed-container" className="mt-4"></div>

        <div className="mt-6 p-4 bg-muted/50 rounded-md">
          <h3 className="font-semibold mb-2">Recommended Approach</h3>
          <p className="text-sm text-muted-foreground">
            For a production decentralized Netflix wrapper, the most viable approach would be:
          </p>
          <ol className="list-decimal list-inside text-sm text-muted-foreground mt-2 space-y-1">
            <li>Use TEE for secure credential management</li>
            <li>Implement server-side rendering to avoid client detection</li>
            <li>Create a browser extension for enhanced permissions</li>
            <li>Use smart contracts only for access control and payments</li>
            <li>Consider legal agreements with content providers</li>
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}