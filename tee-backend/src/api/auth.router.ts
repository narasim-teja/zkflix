import { Router, Request, Response } from 'express';
import { TEEService } from '../services/tee.service';
import { Credentials } from '../types';
import { logger } from '../utils/logger';
import jwt from 'jsonwebtoken';

export function createAuthRouter(teeService: TEEService): Router {
  const router = Router();

  // Store credentials (admin only in production)
  router.post('/credentials', async (req: Request, res: Response) => {
    try {
      const { userId, email, password } = req.body;

      if (!userId || !email || !password) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const credentials: Credentials = { email, password };
      await teeService.storeCredentials(userId, credentials);

      res.json({ success: true, message: 'Credentials stored successfully' });
    } catch (error) {
      logger.error('Failed to store credentials:', error);
      res.status(500).json({ error: 'Failed to store credentials' });
    }
  });

  // Create session
  router.post('/session/create', async (req: Request, res: Response) => {
    try {
      const { userId, queueProof } = req.body;

      if (!userId) {
        return res.status(400).json({ error: 'Missing userId' });
      }

      // TODO: Verify queue proof with smart contract
      // For now, just check if user can access
      const canAccess = await teeService.validateUserAccess(userId);
      if (!canAccess) {
        return res.status(403).json({ error: 'User not authorized for session' });
      }

      // Create session
      const session = await teeService.createSession(userId);

      // Generate session token
      const token = jwt.sign(
        { sessionId: session.id, userId: session.userId },
        process.env.JWT_SECRET!,
        { expiresIn: '24h' }
      );

      res.json({
        success: true,
        sessionId: session.id,
        token,
        expiresAt: session.expiresAt,
      });
    } catch (error) {
      logger.error('Failed to create session:', error);
      res.status(500).json({ error: 'Failed to create session' });
    }
  });

  // Refresh session
  router.post('/session/refresh', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.body;

      if (!sessionId) {
        return res.status(400).json({ error: 'Missing sessionId' });
      }

      const session = await teeService.refreshSession(sessionId);
      if (!session) {
        return res.status(404).json({ error: 'Session not found or expired' });
      }

      res.json({
        success: true,
        sessionId: session.id,
        expiresAt: session.expiresAt,
      });
    } catch (error) {
      logger.error('Failed to refresh session:', error);
      res.status(500).json({ error: 'Failed to refresh session' });
    }
  });

  // End session
  router.post('/session/end', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.body;

      if (!sessionId) {
        return res.status(400).json({ error: 'Missing sessionId' });
      }

      await teeService.endSession(sessionId);

      res.json({ success: true, message: 'Session ended' });
    } catch (error) {
      logger.error('Failed to end session:', error);
      res.status(500).json({ error: 'Failed to end session' });
    }
  });

  // Get TEE stats
  router.get('/stats', async (req: Request, res: Response) => {
    try {
      const stats = await teeService.getStats();
      res.json(stats);
    } catch (error) {
      logger.error('Failed to get stats:', error);
      res.status(500).json({ error: 'Failed to get stats' });
    }
  });

  return router;
}