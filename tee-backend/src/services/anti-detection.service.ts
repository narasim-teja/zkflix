import { BrowserContext, BrowserContextOptions } from 'playwright';

export class AntiDetectionService {
  getBrowserArgs(): string[] {
    return [
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--disable-dev-shm-usage',
      '--disable-features=IsolateOrigins,site-per-process',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1920,1080',
      '--start-maximized',
      '--disable-web-security',
      '--disable-features=IsolateOrigins',
      '--disable-site-isolation-trials',
    ];
  }

  getContextOptions(): BrowserContextOptions {
    const userAgents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    ];

    const viewports = [
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 1536, height: 864 },
      { width: 1440, height: 900 },
    ];

    const selectedViewport = viewports[Math.floor(Math.random() * viewports.length)];

    return {
      userAgent: userAgents[Math.floor(Math.random() * userAgents.length)],
      viewport: {
        width: selectedViewport.width + Math.floor(Math.random() * 10),
        height: selectedViewport.height + Math.floor(Math.random() * 10),
      },
      deviceScaleFactor: 1,
      hasTouch: false,
      isMobile: false,
      locale: 'en-US',
      timezoneId: 'America/New_York',
      permissions: ['geolocation'],
      geolocation: { latitude: 40.7128, longitude: -74.0060 }, // New York
      colorScheme: 'dark',
      reducedMotion: 'no-preference',
      forcedColors: 'none',
    };
  }

  async installEvasions(context: BrowserContext): Promise<void> {
    // Override navigator properties to avoid detection
    await context.addInitScript(() => {
      // Override the navigator.webdriver property
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
        configurable: true,
      });

      // Override navigator.plugins to show common plugins
      Object.defineProperty(navigator, 'plugins', {
        get: () => {
          return [
            {
              0: {
                type: 'application/x-google-chrome-pdf',
                suffixes: 'pdf',
                description: 'Portable Document Format',
                enabledPlugin: true,
              },
              description: 'Portable Document Format',
              filename: 'internal-pdf-viewer',
              length: 1,
              name: 'Chrome PDF Plugin',
            },
            {
              0: {
                type: 'application/pdf',
                suffixes: 'pdf',
                description: 'Portable Document Format',
                enabledPlugin: true,
              },
              description: 'Portable Document Format',
              filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai',
              length: 1,
              name: 'Chrome PDF Viewer',
            },
          ];
        },
      });

      // Add chrome runtime object
      if (!(window as any).chrome) {
        (window as any).chrome = {
          runtime: {
            connect: () => {},
            sendMessage: () => {},
          },
          loadTimes: () => {},
          csi: () => {},
        };
      }

      // Override permissions API
      const originalQuery = window.navigator.permissions.query;
      (window.navigator.permissions as any).query = function(parameters: any) {
        if (parameters.name === 'notifications') {
          return Promise.resolve({ state: 'prompt' } as PermissionStatus);
        }
        return originalQuery.apply(this, arguments as any);
      };

      // Add realistic window properties
      window.DocumentTimeline = window.DocumentTimeline || class {};
      window.DocumentFragment = window.DocumentFragment || class {};
      window.Element = window.Element || class {};
      
      // Override WebGL vendor and renderer
      const getParameter = WebGLRenderingContext.prototype.getParameter;
      WebGLRenderingContext.prototype.getParameter = function(parameter) {
        if (parameter === 37445) {
          return 'Intel Inc.';
        }
        if (parameter === 37446) {
          return 'Intel(R) UHD Graphics 630';
        }
        return getParameter.apply(this, arguments as any);
      };

      // Add battery API
      if ('getBattery' in navigator) {
        (navigator as any).getBattery = async () => ({
          charging: true,
          chargingTime: 0,
          dischargingTime: Infinity,
          level: 0.99,
        });
      }

      // Override navigator.languages
      Object.defineProperty(navigator, 'languages', {
        get: () => ['en-US', 'en'],
      });

      // Override navigator.platform
      Object.defineProperty(navigator, 'platform', {
        get: () => 'Win32',
      });

      // Add realistic screen properties
      Object.defineProperty(screen, 'availHeight', { get: () => 1040 });
      Object.defineProperty(screen, 'availWidth', { get: () => 1920 });
      Object.defineProperty(screen, 'availTop', { get: () => 0 });
      Object.defineProperty(screen, 'availLeft', { get: () => 0 });

      // Override hardwareConcurrency to a common value
      Object.defineProperty(navigator, 'hardwareConcurrency', {
        get: () => 8,
      });

      // Override deviceMemory to a common value
      Object.defineProperty(navigator, 'deviceMemory', {
        get: () => 8,
      });
    });

    // Add mouse movement behavior
    await context.addInitScript(() => {
      // Simulate realistic mouse movements
      let mouseX = 100;
      let mouseY = 100;
      
      const mouseEvent = new MouseEvent('mousemove', {
        clientX: mouseX,
        clientY: mouseY,
        bubbles: true,
        cancelable: true,
      });
      
      // Dispatch random mouse movements occasionally
      setInterval(() => {
        mouseX += (Math.random() - 0.5) * 10;
        mouseY += (Math.random() - 0.5) * 10;
        mouseX = Math.max(0, Math.min(window.innerWidth, mouseX));
        mouseY = Math.max(0, Math.min(window.innerHeight, mouseY));
        
        const event = new MouseEvent('mousemove', {
          clientX: mouseX,
          clientY: mouseY,
          bubbles: true,
          cancelable: true,
        });
        document.dispatchEvent(event);
      }, 10000 + Math.random() * 5000);
    });
  }
}