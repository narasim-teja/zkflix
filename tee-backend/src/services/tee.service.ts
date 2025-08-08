import { NetflixAuthService } from './netflix-auth.service';
import { CredentialStorageService } from './credential-storage.service';
import { SessionManager } from './session-manager.service';
import { Credentials, SessionData, TEEConfig, Cookie } from '../types';
import { logger } from '../utils/logger';
import fs from 'fs/promises';
import path from 'path';

export class TEEService {
  private netflixAuth: NetflixAuthService;
  private credentialStorage: CredentialStorageService;
  private sessionManager: SessionManager;
  private config: TEEConfig;
  private isInitialized: boolean = false;

  constructor(config: TEEConfig) {
    this.config = config;
    this.netflixAuth = new NetflixAuthService();
    this.credentialStorage = new CredentialStorageService(config);
    this.sessionManager = new SessionManager(config.storagePath, this.credentialStorage);
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      logger.info('Initializing TEE service');
      
      // Initialize Netflix auth with Playwright
      await this.netflixAuth.initialize();
      
      // Start session cleanup interval
      setInterval(() => {
        this.sessionManager.cleanupExpiredSessions();
      }, 60 * 60 * 1000); // Every hour
      
      this.isInitialized = true;
      logger.info('TEE service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize TEE service:', error);
      throw error;
    }
  }

  async storeCredentials(userId: string, credentials: Credentials): Promise<void> {
    logger.info('Storing credentials for user', { userId });
    
    // Validate credentials by attempting login
    const authSession = await this.netflixAuth.login(credentials);
    
    // If login successful, store credentials
    await this.credentialStorage.storeCredentials(userId, credentials);
    
    // Store the session cookies for later use (avoids re-login)
    const sessionFilePath = path.join(this.config.storagePath, `${userId}_cookies.json`);
    await fs.writeFile(sessionFilePath, JSON.stringify({
      cookies: authSession.cookies,
      createdAt: Date.now(),
      expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000) // 7 days
    }), 'utf8');
    
    logger.info('Credentials and session cookies stored', { userId });
  }

  async createSession(userId: string, userAddress?: string): Promise<SessionData> {
    logger.info('Creating session for user', { userId, userAddress });
    
    // Check if user already has active session
    const existingSession = this.sessionManager.getActiveSessionByUserId(userId);
    if (existingSession) {
      logger.info('Returning existing session', { userId, sessionId: existingSession.id });
      return existingSession;
    }
    
    // Check for stored session cookies first
    const sessionFilePath = path.join(this.config.storagePath, `${userId}_cookies.json`);
    let cookies = null;
    
    try {
      const storedData = await fs.readFile(sessionFilePath, 'utf8');
      const sessionData = JSON.parse(storedData);
      
      // Check if cookies are still valid (not expired)
      if (sessionData.expiresAt > Date.now()) {
        cookies = sessionData.cookies;
        logger.info('Using stored session cookies', { userId });
      } else {
        // Clean up expired cookie file
        await fs.unlink(sessionFilePath).catch(() => {});
      }
    } catch (error) {
      // No stored cookies or file read error
      logger.debug('No stored session cookies found', { userId });
    }
    
    // If no valid stored cookies, check credentials and login
    if (!cookies) {
      const credentials = await this.credentialStorage.getCredentials(userId);
      if (!credentials) {
        throw new Error('No credentials found for user');
      }
      
      logger.info('No valid stored cookies, performing fresh login', { userId });
      const authSession = await this.netflixAuth.login(credentials);
      cookies = authSession.cookies;
      
      // Store cookies for next time
      await fs.writeFile(sessionFilePath, JSON.stringify({
        cookies: cookies,
        createdAt: Date.now(),
        expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000) // 7 days
      }), 'utf8');
    }
    
    // Create managed session with cookies (skip blockchain verification if no userAddress)
    const session = await this.sessionManager.createSession(userId, userAddress || '', cookies);
    
    logger.info('Session created successfully', { userId, sessionId: session.id });
    return session;
  }

  async refreshSession(sessionId: string): Promise<SessionData | null> {
    logger.info('Refreshing session', { sessionId });
    
    const session = await this.sessionManager.getSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }
    
    // Try to refresh using existing cookies
    const refreshedAuth = await this.netflixAuth.refreshSession(session);
    
    if (!refreshedAuth) {
      // Session expired, need to re-login
      logger.warn('Session refresh failed, re-authenticating', { sessionId });
      
      const credentials = await this.credentialStorage.getCredentials(session.userId);
      if (!credentials) {
        throw new Error('No credentials found for session refresh');
      }
      
      const newAuth = await this.netflixAuth.login(credentials);
      return await this.sessionManager.updateSession(sessionId, newAuth.cookies);
    }
    
    // Update session with refreshed cookies
    return await this.sessionManager.updateSession(sessionId, refreshedAuth.cookies);
  }

  async getSessionCookies(sessionId: string): Promise<Cookie[] | null> {
    const session = await this.sessionManager.getSession(sessionId);
    if (!session) {
      return null;
    }
    
    // Check if cookies are still valid
    if (!this.sessionManager.hasValidNetflixCookies(session)) {
      logger.warn('Session missing required cookies', { sessionId });
      
      // Try to refresh
      const refreshed = await this.refreshSession(sessionId);
      if (!refreshed) {
        return null;
      }
      
      return refreshed.cookies;
    }
    
    return session.cookies;
  }

  async getCookieHeader(sessionId: string, domain: string): Promise<string | null> {
    const session = await this.sessionManager.getSession(sessionId);
    if (!session) {
      return null;
    }
    
    const domainCookies = this.sessionManager.getCookiesForDomain(session, domain);
    return this.sessionManager.getCookieHeader(domainCookies);
  }

  async endSession(sessionId: string): Promise<void> {
    await this.sessionManager.endSession(sessionId);
  }

  async getActiveSessionsCount(): Promise<number> {
    const sessions = await this.sessionManager.getActiveSessions();
    return sessions.length;
  }

  async validateUserAccess(userId: string): Promise<boolean> {
    // Check if user has stored credentials
    const credentials = await this.credentialStorage.getCredentials(userId);
    if (!credentials) {
      return false;
    }
    
    // In production, this would check with smart contract
    // For now, just ensure only one active session exists
    const activeSessions = await this.sessionManager.getActiveSessions();
    const userSessions = activeSessions.filter(s => s.userId === userId);
    
    // User can access if they have no session or are the only active user
    return userSessions.length === 0 || activeSessions.length === 1;
  }

  async getStats(): Promise<any> {
    const sessionStats = await this.sessionManager.getStats();
    
    return {
      teeStatus: 'operational',
      initialized: this.isInitialized,
      sessions: sessionStats,
      timestamp: Date.now(),
    };
  }

  async cleanup(): Promise<void> {
    logger.info('Cleaning up TEE service');
    await this.sessionManager.cleanup();
    await this.netflixAuth.cleanup();
  }

  /**
   * Get the session manager instance for queue API access
   */
  getSessionManager(): SessionManager {
    return this.sessionManager;
  }
}