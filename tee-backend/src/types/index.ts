export interface EncryptedCredentials {
  encrypted: string;
  iv: string;
  authTag: string;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface SessionData {
  id: string;
  userId: string;
  userAddress?: string;
  cookies: Cookie[];
  createdAt: number;
  expiresAt: number;
  isActive: boolean;
  startTime: number;
  endTime?: number;
}

export interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  size: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'Strict' | 'Lax' | 'None';
}

export interface SessionProof {
  proof: string;
  publicInputs: {
    userAddress: string;
    timestamp: number;
    sessionId: string;
  };
  expiresAt: number;
}

export interface QueuePosition {
  userAddress: string;
  position: number;
  joinedAt: number;
  estimatedStartTime: number;
}

export interface TEEConfig {
  mode: 'simulation' | 'production';
  encryptionKey: Buffer;
  storagePath: string;
}

export interface AuthRequest {
  userAddress: string;
  queueProof: string;
  timestamp: number;
}

export interface ProxyRequest {
  sessionProof: string;
  targetUrl: string;
  method: string;
  headers?: Record<string, string>;
  body?: any;
}