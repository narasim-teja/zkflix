import { SessionData, Cookie } from '../types';
import { logger } from '../utils/logger';
import fs from 'fs/promises';
import path from 'path';
import jwt from 'jsonwebtoken';
import { BlockchainIntegrationService } from './blockchain-integration.service';
import { CredentialStorageService } from './credential-storage.service';

export class SessionManager {
  private sessions: Map<string, SessionData> = new Map();
  private storagePath: string;
  private blockchainService?: BlockchainIntegrationService;
  public credentialStorage?: CredentialStorageService;

  constructor(storagePath: string, credentialStorage?: CredentialStorageService) {
    this.storagePath = path.join(storagePath, 'sessions');
    this.credentialStorage = credentialStorage;
    
    // Initialize blockchain integration if contract address is available
    if (process.env.ZKFLIX_QUEUE_CONTRACT_ADDRESS) {
      try {
        this.blockchainService = new BlockchainIntegrationService();
        logger.info('Blockchain integration enabled');
      } catch (error) {
        logger.warn('Blockchain integration disabled:', error);
      }
    } else {
      logger.info('Blockchain integration disabled - no contract address configured');
    }
    
    this.initializeStorage();
  }

  private async initializeStorage(): Promise<void> {
    try {
      await fs.mkdir(this.storagePath, { recursive: true });
      await this.loadSessions();
      
      // Start blockchain event listeners if available
      if (this.blockchainService) {
        await this.blockchainService.startEventListener();
      }
      
      logger.info('Session manager initialized');
    } catch (error) {
      logger.error('Failed to initialize session storage:', error);
      throw error;
    }
  }

  private async loadSessions(): Promise<void> {
    try {
      const files = await fs.readdir(this.storagePath);
      
      for (const file of files) {
        if (file.endsWith('.json')) {
          const filePath = path.join(this.storagePath, file);
          const data = await fs.readFile(filePath, 'utf8');
          const session: SessionData = JSON.parse(data);
          
          // Only load active sessions that haven't expired
          if (session.isActive && session.expiresAt > Date.now()) {
            this.sessions.set(session.id, session);
          } else {
            // Clean up expired sessions
            await fs.unlink(filePath);
          }
        }
      }
      
      logger.info('Loaded sessions', { count: this.sessions.size });
    } catch (error) {
      logger.error('Failed to load sessions:', error);
    }
  }

  /**
   * Create a new session for POC mode (using admin credentials)
   */
  async createSessionForUser(
    adminUserId: string,
    userAddress: string
  ): Promise<SessionData> {
    // Check if user already has an active session
    const existingSession = this.getActiveSessionByUserId(adminUserId);
    if (existingSession) {
      logger.warn('User already has active session', { userId: adminUserId, sessionId: existingSession.id });
      throw new Error('User already has an active session');
    }

    // Verify user is authorized via blockchain queue (if blockchain is enabled)
    if (this.blockchainService) {
      const isAuthorized = await this.blockchainService.verifySessionAuthorization(userAddress);
      if (!isAuthorized) {
        logger.warn('User not authorized to create session', { adminUserId, userAddress });
        throw new Error('User is not authorized to start a session');
      }
    }

    // Get stored session cookies or credentials for admin user
    if (!this.credentialStorage) {
      throw new Error('Credential storage not available');
    }

    // Try to get stored cookies first
    const storagePath = require('path').join(this.storagePath, '../');
    const sessionFilePath = require('path').join(storagePath, `${adminUserId}_cookies.json`);
    
    let cookies: Cookie[] = [];
    
    try {
      const fs = require('fs/promises');
      const storedData = await fs.readFile(sessionFilePath, 'utf8');
      const sessionData = JSON.parse(storedData);
      
      // Check if cookies are still valid (not expired)
      if (sessionData.expiresAt > Date.now()) {
        cookies = sessionData.cookies;
        logger.info('Using stored session cookies for admin user', { adminUserId });
      }
    } catch (error) {
      logger.debug('No stored session cookies found for admin user', { adminUserId });
      
      // If no cookies, we need to get credentials and login
      // For POC, assume admin has set up credentials
      const credentials = await this.credentialStorage.getCredentials(adminUserId);
      if (!credentials) {
        throw new Error(`No credentials found for admin user ${adminUserId}. Please set up admin credentials first.`);
      }
      
      // This would normally trigger a Netflix login, but for POC we'll return an error
      throw new Error('Admin credentials found but no session cookies available. Please ensure admin user has logged in through the TEE service first.');
    }

    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    
    const session: SessionData = {
      id: sessionId,
      userId: adminUserId,
      userAddress,
      cookies,
      createdAt: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
      isActive: true,
      startTime: Date.now(),
      endTime: Date.now() + (24 * 60 * 60 * 1000),
    };

    // Store in memory
    this.sessions.set(session.id, session);

    // Persist to disk
    await this.persistSession(session);

    logger.info('Session created for user', { sessionId: session.id, adminUserId, userAddress });
    return session;
  }

  /**
   * Create a new session with blockchain validation (original method)
   */
  async createSession(
    userId: string, 
    userAddress: string,
    cookies: Cookie[]
  ): Promise<SessionData> {
    // Check if user already has an active session
    const existingSession = this.getActiveSessionByUserId(userId);
    if (existingSession) {
      logger.warn('User already has active session', { userId, sessionId: existingSession.id });
      throw new Error('User already has an active session');
    }

    // Verify user is authorized via blockchain queue (if blockchain is enabled and valid address provided)
    if (this.blockchainService && userAddress && userAddress !== '0x0000000000000000000000000000000000000000' && userAddress !== '') {
      const isAuthorized = await this.blockchainService.verifySessionAuthorization(userAddress);
      if (!isAuthorized) {
        logger.warn('User not authorized to create session', { userId, userAddress });
        throw new Error('User is not authorized to start a session');
      }
    } else if (userAddress === '' || userAddress === '0x0000000000000000000000000000000000000000') {
      logger.info('Skipping blockchain verification - no valid user address provided', { userId });
    }

    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    
    const session: SessionData = {
      id: sessionId,
      userId,
      userAddress,
      cookies,
      createdAt: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
      isActive: true,
      startTime: Date.now(),
      endTime: Date.now() + (24 * 60 * 60 * 1000),
    };

    // Store in memory
    this.sessions.set(session.id, session);

    // Persist to disk
    await this.persistSession(session);

    logger.info('Session created', { sessionId: session.id, userId, userAddress });
    return session;
  }

  /**
   * Create session token for API authentication
   */
  async createSessionToken(sessionId: string): Promise<string> {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const token = jwt.sign(
      {
        sessionId: session.id,
        userId: session.userId,
        userAddress: session.userAddress,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(session.expiresAt / 1000),
      },
      process.env.JWT_SECRET!
    );

    return token;
  }

  /**
   * Validate session token
   */
  async validateSessionToken(token: string): Promise<SessionData | null> {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      const session = await this.getSession(decoded.sessionId);
      
      if (!session || session.userId !== decoded.userId) {
        return null;
      }

      // Verify with blockchain if available
      if (this.blockchainService && session.userAddress) {
        const isValid = await this.blockchainService.isSessionValid(session.id);
        if (!isValid) {
          logger.warn('Session invalid on blockchain', { sessionId: session.id });
          await this.endSession(session.id);
          return null;
        }
      }

      return session;
    } catch (error) {
      logger.warn('Invalid session token:', error);
      return null;
    }
  }

  async updateSession(sessionId: string, cookies: Cookie[]): Promise<SessionData> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    if (!session.isActive) {
      throw new Error('Session is not active');
    }

    if (session.expiresAt < Date.now()) {
      throw new Error('Session has expired');
    }

    // Update cookies
    session.cookies = cookies;

    // Persist changes
    await this.persistSession(session);

    logger.info('Session updated', { sessionId });
    return session;
  }

  async getSession(sessionId: string): Promise<SessionData | null> {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      return null;
    }

    // Check if session is still valid
    if (!session.isActive || session.expiresAt < Date.now()) {
      await this.endSession(sessionId);
      return null;
    }

    return session;
  }

  getActiveSessionByUserId(userId: string): SessionData | null {
    for (const session of this.sessions.values()) {
      if (session.userId === userId && 
          session.isActive && 
          session.expiresAt > Date.now()) {
        return session;
      }
    }
    return null;
  }

  /**
   * End session with blockchain integration
   */
  async endSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }

    // End session on blockchain if available
    if (this.blockchainService && session.userAddress) {
      try {
        await this.blockchainService.endSession(sessionId);
        logger.info('Session ended on blockchain', { sessionId });
      } catch (error) {
        logger.error('Failed to end session on blockchain:', error);
        // Continue with local cleanup even if blockchain call fails
      }
    }

    session.isActive = false;
    session.endTime = Date.now();
    await this.persistSession(session);
    this.sessions.delete(sessionId);

    logger.info('Session ended', { sessionId });
  }

  async getActiveSessions(): Promise<SessionData[]> {
    const activeSessions: SessionData[] = [];
    
    for (const session of this.sessions.values()) {
      if (session.isActive && session.expiresAt > Date.now()) {
        activeSessions.push(session);
      }
    }

    return activeSessions;
  }

  async cleanupExpiredSessions(): Promise<number> {
    const expired: string[] = [];
    
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.expiresAt < Date.now()) {
        expired.push(sessionId);
      }
    }

    for (const sessionId of expired) {
      await this.endSession(sessionId);
    }

    logger.info('Cleaned up expired sessions', { count: expired.length });
    return expired.length;
  }

  /**
   * Get queue status for a user
   */
  async getQueueStatus(userAddress: string) {
    if (!this.blockchainService) {
      throw new Error('Blockchain integration not available');
    }

    return await this.blockchainService.getQueueStatus(userAddress);
  }

  /**
   * Request session from blockchain (simplified POC version)
   */
  async requestBlockchainSession(userAddress: string): Promise<string> {
    if (!this.blockchainService) {
      throw new Error('Blockchain integration not available');
    }

    // In POC mode, we skip ZK proofs and directly request session
    // In production, this would include ZK proof verification
    // Use a dummy 32-byte hash since we're not using real ZK proofs in POC
    const dummyProofHash = '0x0000000000000000000000000000000000000000000000000000000000000000';
    return await this.blockchainService.requestSession(userAddress, dummyProofHash);
  }

  /**
   * Note: Admin functions (reset queue, remove users, etc.) are handled 
   * via Hardhat scripts for simplicity. See contracts/scripts/admin-*.ts
   */

  private async persistSession(session: SessionData): Promise<void> {
    const filePath = path.join(this.storagePath, `${session.id}.json`);
    
    if (!session.isActive) {
      // Remove inactive sessions
      try {
        await fs.unlink(filePath);
      } catch (error) {
        // File might not exist
      }
      return;
    }

    await fs.writeFile(filePath, JSON.stringify(session, null, 2), 'utf8');
  }

  // Extract cookies for a specific domain
  getCookiesForDomain(session: SessionData, domain: string): Cookie[] {
    return session.cookies.filter(cookie => {
      // Match exact domain or subdomain
      return cookie.domain === domain || 
             cookie.domain === `.${domain}` ||
             domain.endsWith(cookie.domain);
    });
  }

  // Convert cookies to header format
  getCookieHeader(cookies: Cookie[]): string {
    return cookies
      .map(cookie => `${cookie.name}=${cookie.value}`)
      .join('; ');
  }

  // Check if session has required Netflix cookies
  hasValidNetflixCookies(session: SessionData): boolean {
    const requiredCookies = ['NetflixId', 'SecureNetflixId'];
    const cookieNames = session.cookies.map(c => c.name);
    
    return requiredCookies.every(required => cookieNames.includes(required));
  }

  // Get session statistics
  async getStats(): Promise<{
    totalSessions: number;
    activeSessions: number;
    expiredSessions: number;
    averageSessionAge: number;
    blockchainIntegration: boolean;
  }> {
    const now = Date.now();
    let totalAge = 0;
    let expiredCount = 0;
    
    for (const session of this.sessions.values()) {
      totalAge += now - session.createdAt;
      if (session.expiresAt < now) {
        expiredCount++;
      }
    }

    return {
      totalSessions: this.sessions.size,
      activeSessions: this.sessions.size - expiredCount,
      expiredSessions: expiredCount,
      averageSessionAge: this.sessions.size > 0 ? totalAge / this.sessions.size : 0,
      blockchainIntegration: !!this.blockchainService,
    };
  }

  /**
   * Cleanup on shutdown
   */
  async cleanup(): Promise<void> {
    if (this.blockchainService) {
      await this.blockchainService.stopEventListener();
    }
    logger.info('Session manager cleanup complete');
  }
}