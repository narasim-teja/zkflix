'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

export default function ProxyTest() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string>('');

  const testProxy = async () => {
    setLoading(true);
    setResult('Testing proxy...');
    
    try {
      // Test the proxy with Netflix homepage
      const response = await fetch('/api/netflix/proxy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: 'https://www.netflix.com',
          method: 'GET',
          headers: {}
        })
      });

      const contentType = response.headers.get('content-type');
      
      if (contentType?.includes('text/html')) {
        const text = await response.text();
        setResult(`Proxy Success! 
Status: ${response.status}
Content-Type: ${contentType}
Body Length: ${text.length} characters
Headers: ${Array.from(response.headers.entries()).map(([k, v]) => `${k}: ${v}`).join('\n')}`);
      } else {
        const data = await response.json();
        setResult(`Proxy Response: ${JSON.stringify(data, null, 2)}`);
      }
    } catch (error) {
      setResult(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 border rounded-md">
      <h3 className="font-semibold mb-2">Proxy Test</h3>
      <Button 
        onClick={testProxy} 
        disabled={loading}
        className="mb-4"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
        Test Netflix Proxy
      </Button>
      {result && (
        <pre className="bg-muted p-3 rounded text-xs overflow-auto max-h-64">
          {result}
        </pre>
      )}
    </div>
  );
}