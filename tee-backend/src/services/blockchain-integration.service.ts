/**
 * Blockchain Integration Service
 * Connects the TEE backend with the smart contract queue system on Base
 */

import { createPublicClient, createWalletClient, http, parseAbi, getContract } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia, base } from 'viem/chains';
import { logger } from '../utils/logger';

const ZKFLIX_QUEUE_ABI = parseAbi([
  'function joinQueue() external',
  'function leaveQueue() external',
  'function requestSession(bytes32 zkProofHash) external',
  'function endSession(bytes32 sessionId) external',
  'function submitZKProof(bytes32 proofHash) external',
  'function getQueuePosition(address user) external view returns (uint256)',
  'function getQueueLength() external view returns (uint256)',
  'function getNextUser() external view returns (address)',
  'function isSessionValid(bytes32 sessionId) external view returns (bool)',
  'function hasActiveSession() external view returns (bool)',
  'event UserJoinedQueue(address indexed user, uint256 position, uint256 timestamp)',
  'event SessionStarted(address indexed user, bytes32 indexed sessionId, uint256 startTime, uint256 endTime)',
  'event SessionEnded(address indexed user, bytes32 indexed sessionId, uint256 endTime)',
]);

export interface QueueStatus {
  position: number;
  isInQueue: boolean;
  isNext: boolean;
  queueLength: number;
  hasActiveSession: boolean;
}

export interface SessionInfo {
  sessionId: string;
  user: string;
  startTime: number;
  endTime: number;
  isActive: boolean;
}

export class BlockchainIntegrationService {
  private readonly publicClient;
  private readonly walletClient;
  private readonly account;
  private readonly contractAddress: string;
  private readonly networkId: number;

  constructor() {
    // Use Base Sepolia for testnet, Base for mainnet
    const network = process.env.BLOCKCHAIN_NETWORK === 'mainnet' ? base : baseSepolia;
    this.networkId = network.id;
    
    this.contractAddress = process.env.ZKFLIX_QUEUE_CONTRACT_ADDRESS || '';
    
    if (!this.contractAddress) {
      throw new Error('ZKFLIX_QUEUE_CONTRACT_ADDRESS environment variable is required');
    }

    // Initialize clients
    this.publicClient = createPublicClient({
      chain: network,
      transport: http(process.env.BASE_RPC_URL || (network === base ? 
        'https://mainnet.base.org' : 
        'https://sepolia.base.org'
      )),
    });

    // Initialize wallet client for contract interactions (if private key is provided)
    if (process.env.TEE_PRIVATE_KEY) {
      this.account = privateKeyToAccount(process.env.TEE_PRIVATE_KEY as `0x${string}`);
      this.walletClient = createWalletClient({
        chain: network,
        transport: http(),
        account: this.account,
      });
    }

    logger.info(`Blockchain integration initialized on ${network.name} (ID: ${network.id})`);
  }

  /**
   * Get queue status for a user
   */
  async getQueueStatus(userAddress: string): Promise<QueueStatus> {
    try {
      const contract = getContract({
        address: this.contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        client: this.publicClient,
      });

      const [position, queueLength, nextUser, hasActiveSession] = await Promise.all([
        contract.read.getQueuePosition([userAddress as `0x${string}`]),
        contract.read.getQueueLength(),
        contract.read.getNextUser(),
        contract.read.hasActiveSession(),
      ]);

      const isInQueue = position < Number.MAX_SAFE_INTEGER;
      const isNext = nextUser.toLowerCase() === userAddress.toLowerCase();

      return {
        position: Number(position),
        isInQueue,
        isNext,
        queueLength: Number(queueLength),
        hasActiveSession: hasActiveSession as boolean,
      };
    } catch (error) {
      logger.error(`Error getting queue status for ${userAddress}:`, error);
      throw error;
    }
  }

  /**
   * Verify if a user is authorized to start a session
   */
  async verifySessionAuthorization(userAddress: string): Promise<boolean> {
    try {
      const queueStatus = await this.getQueueStatus(userAddress);
      
      // User must be next in line and no active session should exist
      return queueStatus.isNext && !queueStatus.hasActiveSession;
    } catch (error) {
      logger.error(`Error verifying session authorization for ${userAddress}:`, error);
      return false;
    }
  }

  // Note: Admin functions are handled via Hardhat scripts for simplicity
  // See contracts/scripts/admin-*.ts for queue management

  /**
   * Request session from smart contract (POC version - no ZK proofs)
   */
  async requestSession(userAddress: string, proofHash: string = '0x0000000000000000000000000000000000000000000000000000000000000000'): Promise<string> {
    if (!this.walletClient || !this.account) {
      throw new Error('Wallet client not initialized. TEE_PRIVATE_KEY required.');
    }

    try {
      // First verify the user is authorized
      const isAuthorized = await this.verifySessionAuthorization(userAddress);
      if (!isAuthorized) {
        throw new Error('User is not authorized to start a session');
      }

      const hash = await this.walletClient.writeContract({
        address: this.contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        functionName: 'requestSession',
        args: [proofHash as `0x${string}`],
      });

      logger.info(`Session requested for ${userAddress}: ${hash}`);
      return hash;
    } catch (error) {
      logger.error(`Error requesting session for ${userAddress}:`, error);
      throw error;
    }
  }

  /**
   * End session in smart contract
   */
  async endSession(sessionId: string): Promise<string> {
    if (!this.walletClient || !this.account) {
      throw new Error('Wallet client not initialized. TEE_PRIVATE_KEY required.');
    }

    try {
      const hash = await this.walletClient.writeContract({
        address: this.contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        functionName: 'endSession',
        args: [sessionId as `0x${string}`],
      });

      logger.info(`Session ended: ${hash}`);
      return hash;
    } catch (error) {
      logger.error(`Error ending session ${sessionId}:`, error);
      throw error;
    }
  }

  /**
   * Check if a session is valid on-chain
   */
  async isSessionValid(sessionId: string): Promise<boolean> {
    try {
      const contract = getContract({
        address: this.contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        client: this.publicClient,
      });

      const isValid = await contract.read.isSessionValid([sessionId as `0x${string}`]);
      return isValid as boolean;
    } catch (error) {
      logger.error(`Error checking session validity ${sessionId}:`, error);
      return false;
    }
  }

  /**
   * Listen to contract events for real-time updates
   */
  async startEventListener(): Promise<void> {
    try {
      // Listen for UserJoinedQueue events
      const unsubscribeUserJoined = this.publicClient.watchContractEvent({
        address: this.contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        eventName: 'UserJoinedQueue',
        onLogs: (logs) => {
          logs.forEach((log) => {
            logger.info(`User joined queue:`, {
              user: log.args.user,
              position: log.args.position,
              timestamp: log.args.timestamp,
            });
          });
        },
      });

      // Listen for SessionStarted events
      const unsubscribeSessionStarted = this.publicClient.watchContractEvent({
        address: this.contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        eventName: 'SessionStarted',
        onLogs: (logs) => {
          logs.forEach((log) => {
            logger.info(`Session started:`, {
              user: log.args.user,
              sessionId: log.args.sessionId,
              startTime: log.args.startTime,
              endTime: log.args.endTime,
            });
          });
        },
      });

      // Listen for SessionEnded events
      const unsubscribeSessionEnded = this.publicClient.watchContractEvent({
        address: this.contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        eventName: 'SessionEnded',
        onLogs: (logs) => {
          logs.forEach((log) => {
            logger.info(`Session ended:`, {
              user: log.args.user,
              sessionId: log.args.sessionId,
              endTime: log.args.endTime,
            });
          });
        },
      });

      logger.info('Contract event listeners started');

      // Store unsubscribe functions for cleanup
      this.eventUnsubscribers = [
        unsubscribeUserJoined,
        unsubscribeSessionStarted,
        unsubscribeSessionEnded,
      ];
    } catch (error) {
      logger.error('Error starting event listeners:', error);
      throw error;
    }
  }

  private eventUnsubscribers: Array<() => void> = [];

  /**
   * Stop event listeners
   */
  async stopEventListener(): Promise<void> {
    this.eventUnsubscribers.forEach(unsubscribe => unsubscribe());
    this.eventUnsubscribers = [];
    logger.info('Contract event listeners stopped');
  }

  /**
   * Get current network info
   */
  getNetworkInfo() {
    return {
      networkId: this.networkId,
      contractAddress: this.contractAddress,
      hasWallet: !!this.walletClient,
    };
  }
}