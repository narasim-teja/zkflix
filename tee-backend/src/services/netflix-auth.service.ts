import { chromium, Browser, BrowserContext, Page, Cookie as PlaywrightCookie } from 'playwright';
import { Cookie, Credentials, SessionData } from '../types';
import { logger } from '../utils/logger';
import { AntiDetectionService } from './anti-detection.service';
import crypto from 'crypto';
const uuidv4 = () => crypto.randomUUID();

export class NetflixAuthService {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private antiDetection: AntiDetectionService;

  constructor() {
    this.antiDetection = new AntiDetectionService();
  }

  async initialize(): Promise<void> {
    try {
      logger.info('Initializing Netflix auth service with Playwright');
      
      // Launch browser with stealth settings
      this.browser = await chromium.launch({
        headless: process.env.HEADLESS_BROWSER === 'true',
        args: this.antiDetection.getBrowserArgs(),
      });

      // Create context with anti-detection measures
      this.context = await this.browser.newContext(
        this.antiDetection.getContextOptions()
      );

      // Install anti-detection scripts
      await this.antiDetection.installEvasions(this.context);
      
      logger.info('Netflix auth service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Netflix auth service:', error);
      throw error;
    }
  }

  async login(credentials: Credentials): Promise<SessionData> {
    if (!this.context) {
      throw new Error('Browser context not initialized');
    }

    const page = await this.context.newPage();
    
    try {
      logger.info('Starting Netflix login process');
      
      // Navigate to Netflix login page
      await page.goto('https://www.netflix.com/login', {
        waitUntil: 'networkidle',
        timeout: parseInt(process.env.BROWSER_TIMEOUT || '30000'),
      });

      // Check if already logged in
      if (await this.isAlreadyLoggedIn(page)) {
        logger.info('Already logged in, extracting session');
        return await this.extractSessionData(page);
      }

      // Perform login with human-like behavior
      await this.performLogin(page, credentials);

      // Wait for successful login
      await this.waitForLogin(page);
      
      // Log current URL for debugging
      logger.info('Current URL after login:', page.url());
      
      // Take a screenshot for debugging
      await page.screenshot({ path: 'netflix-after-login.png' });

      // Handle 2FA if required
      if (await this.requires2FA(page)) {
        logger.warn('2FA required - manual intervention needed');
        // In production, this would integrate with a 2FA handling system
        throw new Error('2FA authentication required - not implemented');
      }

      // Extract session data
      const sessionData = await this.extractSessionData(page);
      
      logger.info('Netflix login successful', { sessionId: sessionData.id });
      return sessionData;
      
    } catch (error) {
      logger.error('Netflix login failed:', error);
      await page.screenshot({ path: 'login-error.png' });
      throw error;
    } finally {
      await page.close();
    }
  }

  private async isAlreadyLoggedIn(page: Page): Promise<boolean> {
    try {
      // Check for profile selection or browse page
      const profileSelector = await page.locator('[data-uia="profile-link"]').count();
      const browseSelector = await page.locator('[data-uia="navigation-menu"]').count();
      
      return profileSelector > 0 || browseSelector > 0;
    } catch {
      return false;
    }
  }

  private async performLogin(page: Page, credentials: Credentials): Promise<void> {
    // Wait for login form
    await page.waitForSelector('input[name="userLoginId"]', { state: 'visible' });
    
    // Clear and type email with human-like delays
    await page.click('input[name="userLoginId"]');
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Delete');
    await this.humanType(page, credentials.email);
    
    // Tab to password field
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300 + Math.random() * 200);
    
    // Type password
    await this.humanType(page, credentials.password);
    
    // Click sign in button
    await page.waitForTimeout(500 + Math.random() * 500);
    await page.click('button[type="submit"]');
  }

  private async humanType(page: Page, text: string): Promise<void> {
    for (const char of text) {
      await page.keyboard.type(char);
      // Random delay between 50-200ms per character
      await page.waitForTimeout(50 + Math.random() * 150);
    }
  }

  private async waitForLogin(page: Page): Promise<void> {
    try {
      // Wait for URL to change from login page
      await page.waitForURL((url) => !url.toString().includes('/login'), {
        timeout: 30000,
      });
      
      // Additional wait for any redirects
      await page.waitForTimeout(2000);
      
      // Check if we're on profile selection page
      const currentUrl = page.url();
      if (currentUrl.includes('/profiles') || currentUrl.includes('browse')) {
        logger.info('Profile selection page detected, selecting first profile');
        await this.selectProfile(page);
      }
      
    } catch (error) {
      // Check if we're on an error page
      const errorMessage = await page.locator('[data-uia="error-message"]').textContent();
      if (errorMessage) {
        throw new Error(`Netflix login error: ${errorMessage}`);
      }
      throw error;
    }
  }

  private async selectProfile(page: Page): Promise<void> {
    try {
      // Wait for profile selection to load
      await page.waitForTimeout(1000);
      
      // Try different selectors for profile links
      const profileSelectors = [
        '[data-uia="profile-link"]',
        '.profile-link',
        'a[href*="/browse"]',
        '.profile-icon',
      ];
      
      for (const selector of profileSelectors) {
        const profileElement = page.locator(selector).first();
        if (await profileElement.count() > 0) {
          logger.info(`Clicking profile using selector: ${selector}`);
          await profileElement.click();
          break;
        }
      }
      
      // Wait for navigation to complete
      await page.waitForURL((url) => url.toString().includes('/browse'), {
        timeout: 10000,
      });
      
      // Wait for page to fully load
      await page.waitForTimeout(3000);
      
    } catch (error) {
      logger.warn('Failed to select profile automatically', error);
      // Continue anyway - cookies might still be available
    }
  }

  private async requires2FA(page: Page): Promise<boolean> {
    const twoFactorSelectors = [
      'text=Enter Code',
      'text=Verify Your Identity',
      '[data-uia="two-factor-input"]',
    ];
    
    for (const selector of twoFactorSelectors) {
      if (await page.locator(selector).count() > 0) {
        return true;
      }
    }
    
    return false;
  }

  private async extractSessionData(page: Page): Promise<SessionData> {
    // Get all cookies
    const playwrightCookies = await this.context!.cookies();
    
    // Convert Playwright cookies to our format
    const cookies: Cookie[] = playwrightCookies.map(this.convertCookie);
    
    // Find essential Netflix cookies
    const essentialCookies = ['NetflixId', 'SecureNetflixId', 'memclid'];
    const hasEssentialCookies = essentialCookies.every(name =>
      cookies.some(cookie => cookie.name === name)
    );
    
    // Log available cookies for debugging
    logger.debug('Available cookies:', cookies.map(c => c.name));
    
    if (!hasEssentialCookies) {
      // Check for alternate essential cookies that might indicate successful login
      const alternateIndicators = cookies.some(cookie => 
        cookie.name.includes('netflix') || 
        cookie.name.includes('nfvdid') ||
        cookie.name.includes('flwssn')
      );
      
      if (!alternateIndicators || cookies.length < 5) {
        throw new Error('Failed to extract essential Netflix cookies');
      }
      
      logger.warn('Essential cookies missing, but proceeding with available cookies');
    }
    
    // Create session data
    const sessionData: SessionData = {
      id: `sess_${uuidv4()}`,
      userId: '', // Will be set by the calling service
      userAddress: '', // Will be set by the calling service
      cookies,
      createdAt: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
      isActive: true,
      startTime: Date.now(),
      endTime: Date.now() + (24 * 60 * 60 * 1000),
    };
    
    return sessionData;
  }

  private convertCookie(cookie: PlaywrightCookie): Cookie {
    return {
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path,
      expires: cookie.expires || -1,
      size: cookie.name.length + cookie.value.length,
      httpOnly: cookie.httpOnly,
      secure: cookie.secure,
      sameSite: cookie.sameSite as 'Strict' | 'Lax' | 'None',
    };
  }

  async refreshSession(sessionData: SessionData): Promise<SessionData | null> {
    if (!this.context) {
      throw new Error('Browser context not initialized');
    }

    const page = await this.context.newPage();
    
    try {
      // Load existing cookies
      await this.context.addCookies(
        sessionData.cookies.map(cookie => ({
          name: cookie.name,
          value: cookie.value,
          domain: cookie.domain,
          path: cookie.path,
          expires: cookie.expires,
          httpOnly: cookie.httpOnly,
          secure: cookie.secure,
          sameSite: cookie.sameSite,
        }))
      );
      
      // Navigate to Netflix
      await page.goto('https://www.netflix.com', {
        waitUntil: 'networkidle',
      });
      
      // Check if still logged in
      if (!await this.isAlreadyLoggedIn(page)) {
        logger.warn('Session expired, login required');
        return null;
      }
      
      // Extract refreshed session
      return await this.extractSessionData(page);
      
    } catch (error) {
      logger.error('Session refresh failed:', error);
      return null;
    } finally {
      await page.close();
    }
  }

  async cleanup(): Promise<void> {
    if (this.context) {
      await this.context.close();
    }
    if (this.browser) {
      await this.browser.close();
    }
    
    this.context = null;
    this.browser = null;
  }
}