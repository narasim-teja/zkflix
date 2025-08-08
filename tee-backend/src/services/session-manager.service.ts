import { SessionData, Cookie } from '../types';
import { logger } from '../utils/logger';
import fs from 'fs/promises';
import path from 'path';

export class SessionManagerService {
  private sessions: Map<string, SessionData> = new Map();
  private storagePath: string;

  constructor(storagePath: string) {
    this.storagePath = path.join(storagePath, 'sessions');
    this.initializeStorage();
  }

  private async initializeStorage(): Promise<void> {
    try {
      await fs.mkdir(this.storagePath, { recursive: true });
      await this.loadSessions();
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

  async createSession(userId: string, cookies: Cookie[]): Promise<SessionData> {
    // Check if user already has an active session
    const existingSession = this.getActiveSessionByUserId(userId);
    if (existingSession) {
      logger.warn('User already has active session', { userId, sessionId: existingSession.id });
      throw new Error('User already has an active session');
    }

    const session: SessionData = {
      id: `sess_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      userId,
      cookies,
      createdAt: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
      isActive: true,
    };

    // Store in memory
    this.sessions.set(session.id, session);

    // Persist to disk
    await this.persistSession(session);

    logger.info('Session created', { sessionId: session.id, userId });
    return session;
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

  async endSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }

    session.isActive = false;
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
    };
  }
}