import { Router, Request, Response } from 'express';
import { TEEService } from '../services/tee.service';
import { logger } from '../utils/logger';
import jwt from 'jsonwebtoken';

interface AuthenticatedRequest extends Request {
  sessionId?: string;
  userId?: string;
}

export function createProxyRouter(teeService: TEEService): Router {
  const router = Router();

  // Middleware to verify session token
  const verifyToken = (req: AuthenticatedRequest, res: Response, next: Function) => {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      req.sessionId = decoded.sessionId;
      req.userId = decoded.userId;
      next();
    } catch (error) {
      return res.status(401).json({ error: 'Invalid token' });
    }
  };

  // Proxy Netflix request with authentication
  router.post('/request', verifyToken, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { targetUrl, method = 'GET', headers = {}, body } = req.body;

      if (!targetUrl) {
        return res.status(400).json({ error: 'Missing targetUrl' });
      }

      // Validate URL is Netflix domain
      const url = new URL(targetUrl);
      const allowedDomains = ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxext.com'];
      const isAllowed = allowedDomains.some(domain => url.hostname.includes(domain));
      
      if (!isAllowed) {
        return res.status(403).json({ error: 'Only Netflix domains allowed' });
      }

      // Get session cookies
      const cookieHeader = await teeService.getCookieHeader(req.sessionId!, url.hostname);
      if (!cookieHeader) {
        return res.status(401).json({ error: 'Session expired or invalid' });
      }

      // Prepare headers with authentication
      const proxyHeaders: Record<string, string> = {
        ...headers,
        'Cookie': cookieHeader,
        'User-Agent': headers['User-Agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': headers['Accept'] || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': headers['Accept-Language'] || 'en-US,en;q=0.9',
      };

      // Remove headers that might cause issues
      delete proxyHeaders['Host'];
      delete proxyHeaders['Origin'];
      delete proxyHeaders['Referer'];

      logger.info('Proxying authenticated request', { 
        sessionId: req.sessionId, 
        targetUrl: url.pathname 
      });

      // Make the request
      const response = await fetch(targetUrl, {
        method,
        headers: proxyHeaders,
        body: method !== 'GET' && method !== 'HEAD' ? body : undefined,
        redirect: 'manual',
      });

      // Handle redirects
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('Location');
        if (location) {
          return res.json({
            redirect: true,
            location,
            status: response.status,
          });
        }
      }

      // Get response body
      const contentType = response.headers.get('content-type') || '';
      let responseBody;

      if (contentType.includes('application/json')) {
        responseBody = await response.json();
      } else if (contentType.includes('text')) {
        responseBody = await response.text();
      } else {
        // Binary data
        const buffer = await response.arrayBuffer();
        responseBody = Buffer.from(buffer).toString('base64');
      }

      // Convert headers to object
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      // Return proxied response
      res.json({
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
        body: responseBody,
        contentType,
      });

    } catch (error) {
      logger.error('Proxy request failed:', error);
      res.status(500).json({ error: 'Proxy request failed' });
    }
  });

  // Get cookies for a specific domain
  router.get('/cookies/:domain', verifyToken, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { domain } = req.params;
      
      const cookieHeader = await teeService.getCookieHeader(req.sessionId!, domain);
      if (!cookieHeader) {
        return res.status(404).json({ error: 'No cookies found for domain' });
      }

      res.json({ 
        success: true, 
        cookieHeader,
        domain,
      });
    } catch (error) {
      logger.error('Failed to get cookies:', error);
      res.status(500).json({ error: 'Failed to get cookies' });
    }
  });

  return router;
}