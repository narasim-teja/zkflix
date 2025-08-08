/**
 * Queue API Router for TEE Backend
 * Provides endpoints for blockchain queue interaction
 */

import express from 'express';
import { SessionManager } from '../services/session-manager.service';
import { logger } from '../utils/logger';

export function createQueueRouter(sessionManager: SessionManager): express.Router {
  const router = express.Router();

  /**
   * Get queue status for a user
   * GET /api/tee/queue/status/:userAddress
   */
  router.get('/status/:userAddress', async (req, res) => {
    try {
      const { userAddress } = req.params;
      
      if (!userAddress) {
        return res.status(400).json({
          error: 'User address is required',
        });
      }

      const queueStatus = await sessionManager.getQueueStatus(userAddress);
      
      res.json({
        success: true,
        ...queueStatus,
        timestamp: Date.now(),
      });

    } catch (error) {
      logger.error('Error getting queue status:', error);
      
      if (error instanceof Error && error.message.includes('not available')) {
        return res.status(503).json({
          error: 'Blockchain integration not available',
          details: 'Contract address or private key not configured',
        });
      }

      res.status(500).json({
        error: 'Failed to get queue status',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * Request session from blockchain queue
   * POST /api/tee/queue/request-session
   */
  router.post('/request-session', async (req, res) => {
    try {
      const { userAddress } = req.body;
      
      if (!userAddress) {
        return res.status(400).json({
          error: 'User address is required',
        });
      }

      // Check if user is next in queue first
      const queueStatus = await sessionManager.getQueueStatus(userAddress);
      if (!queueStatus.isNext) {
        return res.status(403).json({
          error: 'Not your turn in queue',
          position: queueStatus.position,
          queueLength: queueStatus.queueLength,
        });
      }

      // Request session from blockchain (POC version without ZK proofs)
      const txHash = await sessionManager.requestBlockchainSession(userAddress);
      
      res.json({
        success: true,
        message: 'Session request submitted to blockchain',
        transactionHash: txHash,
        userAddress,
        timestamp: Date.now(),
      });

    } catch (error) {
      logger.error('Error requesting session:', error);
      
      if (error instanceof Error && error.message.includes('not available')) {
        return res.status(503).json({
          error: 'Blockchain integration not available',
          details: 'Contract address or private key not configured',
        });
      }

      res.status(500).json({
        error: 'Failed to request session',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * Handle successful blockchain session request
   * POST /api/tee/queue/session-created
   * Called after user successfully calls requestSession() on smart contract
   */
  router.post('/session-created', async (req, res) => {
    try {
      const { userAddress, transactionHash } = req.body;

      if (!userAddress || !transactionHash) {
        return res.status(400).json({
          error: 'userAddress and transactionHash are required'
        });
      }

      logger.info('Processing session creation request', { userAddress, transactionHash });

      // Verify the user is authorized to create a session
      const queueStatus = await sessionManager.getQueueStatus(userAddress);
      
      if (!queueStatus.isNext) {
        logger.warn('User attempted to create session but is not next in queue', { 
          userAddress, 
          position: queueStatus.position 
        });
        return res.status(403).json({
          error: 'User is not next in queue',
          queueStatus
        });
      }

      // Create Netflix session using admin credentials (POC mode)
      // In production, this would use the user's own credentials stored securely
      const session = await sessionManager.createSessionForUser(
        'test-user-1', // Admin user ID for POC (has Netflix credentials)
        userAddress    // Track the actual user's wallet address
      );

      // Generate session token for client
      const sessionToken = await sessionManager.createSessionToken(session.id);

      logger.info('Netflix session created successfully', {
        sessionId: session.id,
        userAddress,
        transactionHash
      });

      res.json({
        success: true,
        sessionId: session.id,
        sessionToken,
        message: 'Netflix session created successfully',
        expiresAt: session.expiresAt,
        transactionHash
      });

    } catch (error) {
      logger.error('Error creating session:', error);
      res.status(500).json({
        error: 'Failed to create Netflix session',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  /**
   * Get active sessions count
   * GET /api/tee/queue/sessions
   */
  router.get('/sessions', async (req, res) => {
    try {
      const stats = await sessionManager.getStats();
      
      res.json({
        success: true,
        activeSessions: stats.activeSessions,
        totalSessions: stats.totalSessions,
        blockchainEnabled: stats.blockchainIntegration,
        timestamp: Date.now(),
      });

    } catch (error) {
      logger.error('Error getting session stats:', error);
      res.status(500).json({
        error: 'Failed to get session stats',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * Health check for queue service
   * GET /api/tee/queue/health
   */
  router.get('/health', async (req, res) => {
    try {
      const stats = await sessionManager.getStats();
      
      res.json({
        success: true,
        service: 'Queue Service',
        status: 'healthy',
        blockchainIntegration: stats.blockchainIntegration,
        timestamp: Date.now(),
      });
    } catch (error) {
      res.json({
        success: false,
        service: 'Queue Service',
        status: 'degraded',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: Date.now(),
      });
    }
  });

  return router;
}