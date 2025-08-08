import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { EncryptedCredentials, Credentials, TEEConfig } from '../types';
import { logger } from '../utils/logger';

export class CredentialStorageService {
  private readonly algorithm = 'aes-256-gcm';
  private readonly keyDerivationIterations = 100000;
  private encryptionKey: Buffer;
  private storagePath: string;

  constructor(config: TEEConfig) {
    this.encryptionKey = config.encryptionKey;
    this.storagePath = config.storagePath;
    this.initializeStorage();
  }

  private async initializeStorage(): Promise<void> {
    try {
      await fs.mkdir(this.storagePath, { recursive: true });
      logger.info('Credential storage initialized', { path: this.storagePath });
    } catch (error) {
      logger.error('Failed to initialize storage:', error);
      throw error;
    }
  }

  async storeCredentials(userId: string, credentials: Credentials): Promise<void> {
    try {
      logger.info('Storing credentials for user', { userId });
      
      // Encrypt credentials
      const encrypted = await this.encrypt(credentials);
      
      // Create file path with user ID hash
      const userHash = crypto.createHash('sha256').update(userId).digest('hex');
      const filePath = path.join(this.storagePath, `${userHash}.enc`);
      
      // Write encrypted data
      await fs.writeFile(filePath, JSON.stringify(encrypted), 'utf8');
      
      // Set restrictive permissions (read/write for owner only)
      await fs.chmod(filePath, 0o600);
      
      logger.info('Credentials stored successfully', { userId });
    } catch (error) {
      logger.error('Failed to store credentials:', error);
      throw new Error('Failed to store credentials securely');
    }
  }

  async getCredentials(userId: string): Promise<Credentials | null> {
    try {
      // Create file path with user ID hash
      const userHash = crypto.createHash('sha256').update(userId).digest('hex');
      const filePath = path.join(this.storagePath, `${userHash}.enc`);
      
      // Check if file exists
      try {
        await fs.access(filePath);
      } catch {
        logger.warn('No credentials found for user', { userId });
        return null;
      }
      
      // Read encrypted data
      const encryptedData = await fs.readFile(filePath, 'utf8');
      const encrypted: EncryptedCredentials = JSON.parse(encryptedData);
      
      // Decrypt credentials
      const decrypted = await this.decrypt(encrypted);
      
      logger.info('Credentials retrieved successfully', { userId });
      return decrypted;
    } catch (error) {
      logger.error('Failed to retrieve credentials:', error);
      throw new Error('Failed to retrieve credentials');
    }
  }

  async deleteCredentials(userId: string): Promise<void> {
    try {
      const userHash = crypto.createHash('sha256').update(userId).digest('hex');
      const filePath = path.join(this.storagePath, `${userHash}.enc`);
      
      await fs.unlink(filePath);
      logger.info('Credentials deleted', { userId });
    } catch (error) {
      logger.error('Failed to delete credentials:', error);
      throw new Error('Failed to delete credentials');
    }
  }

  private async encrypt(data: Credentials): Promise<EncryptedCredentials> {
    // Generate random IV
    const iv = crypto.randomBytes(16);
    
    // Create cipher
    const cipher = crypto.createCipheriv(this.algorithm, this.encryptionKey, iv);
    
    // Encrypt data
    const plaintext = JSON.stringify(data);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    
    // Get auth tag
    const authTag = cipher.getAuthTag();
    
    return {
      encrypted: encrypted.toString('base64'),
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
    };
  }

  private async decrypt(encryptedData: EncryptedCredentials): Promise<Credentials> {
    // Parse base64 values
    const encrypted = Buffer.from(encryptedData.encrypted, 'base64');
    const iv = Buffer.from(encryptedData.iv, 'base64');
    const authTag = Buffer.from(encryptedData.authTag, 'base64');
    
    // Create decipher
    const decipher = crypto.createDecipheriv(this.algorithm, this.encryptionKey, iv);
    decipher.setAuthTag(authTag);
    
    // Decrypt data
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    
    return JSON.parse(decrypted.toString('utf8'));
  }

  async rotateEncryptionKey(newKey: Buffer): Promise<void> {
    logger.info('Starting encryption key rotation');
    
    try {
      // Read all encrypted files
      const files = await fs.readdir(this.storagePath);
      const encFiles = files.filter(f => f.endsWith('.enc'));
      
      // Decrypt with old key and re-encrypt with new key
      for (const file of encFiles) {
        const filePath = path.join(this.storagePath, file);
        const encryptedData = await fs.readFile(filePath, 'utf8');
        const encrypted: EncryptedCredentials = JSON.parse(encryptedData);
        
        // Decrypt with current key
        const decrypted = await this.decrypt(encrypted);
        
        // Update key
        const oldKey = this.encryptionKey;
        this.encryptionKey = newKey;
        
        try {
          // Re-encrypt with new key
          const reEncrypted = await this.encrypt(decrypted);
          await fs.writeFile(filePath, JSON.stringify(reEncrypted), 'utf8');
        } catch (error) {
          // Rollback on error
          this.encryptionKey = oldKey;
          throw error;
        }
      }
      
      logger.info('Encryption key rotation completed', { filesRotated: encFiles.length });
    } catch (error) {
      logger.error('Key rotation failed:', error);
      throw new Error('Failed to rotate encryption key');
    }
  }

  // Generate a secure random key
  static generateEncryptionKey(): Buffer {
    return crypto.randomBytes(32);
  }

  // Derive key from password (for development)
  static async deriveKeyFromPassword(password: string, salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      crypto.pbkdf2(password, salt, 100000, 32, 'sha256', (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      });
    });
  }
}