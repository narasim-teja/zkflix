import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { TEEService } from './services/tee.service';
import { TEEConfig } from './types';
import { createAuthRouter } from './api/auth.router';
import { createProxyRouter } from './api/proxy.router';
import { createQueueRouter } from './api/queue.router';
import { logger } from './utils/logger';
import { CredentialStorageService } from './services/credential-storage.service';

// Load environment variables
dotenv.config();

// Validate required environment variables
const requiredEnvVars = ['JWT_SECRET', 'ENCRYPTION_KEY'];
for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    logger.error(`Missing required environment variable: ${envVar}`);
    process.exit(1);
  }
}

// Create Express app
const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '10'),
  message: 'Too many requests from this IP',
});
app.use('/api/', limiter);

// Initialize TEE service
const teeConfig: TEEConfig = {
  mode: process.env.TEE_MODE as 'simulation' | 'production' || 'simulation',
  encryptionKey: Buffer.from(process.env.ENCRYPTION_KEY!, 'hex'),
  storagePath: process.env.SECURE_STORAGE_PATH || './secure-storage',
};

const teeService = new TEEService(teeConfig);

// Routes
app.use('/api/tee/auth', createAuthRouter(teeService));
app.use('/api/tee/proxy', createProxyRouter(teeService));
app.use('/api/tee/queue', createQueueRouter(teeService.getSessionManager()));

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    mode: teeConfig.mode,
  });
});

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
async function start() {
  try {
    // Initialize TEE service
    await teeService.initialize();
    
    // Start listening
    app.listen(PORT, () => {
      logger.info(`TEE backend server running on port ${PORT}`);
      logger.info(`Mode: ${teeConfig.mode}`);
      logger.info(`Health check: http://localhost:${PORT}/health`);
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      logger.info('SIGTERM received, shutting down gracefully');
      await teeService.cleanup();
      process.exit(0);
    });

    process.on('SIGINT', async () => {
      logger.info('SIGINT received, shutting down gracefully');
      await teeService.cleanup();
      process.exit(0);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();