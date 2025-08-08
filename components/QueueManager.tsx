'use client';

import { useState, useEffect } from 'react';
import { useAccount, useWriteContract, useReadContract, useWaitForTransactionReceipt } from 'wagmi';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Clock, Zap, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { ZKFLIX_QUEUE_ABI, CONTRACT_ADDRESSES } from '@/lib/web3-config';
import { baseSepolia } from 'wagmi/chains';


export default function QueueManager() {
  const { address, isConnected, chain } = useAccount();
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [isInQueue, setIsInQueue] = useState(false);
  const [isGeneratingProof, setIsGeneratingProof] = useState(false);
  const [error, setError] = useState<string>('');

  const contractAddress = CONTRACT_ADDRESSES[chain?.id as keyof typeof CONTRACT_ADDRESSES || baseSepolia.id]?.zkFlixQueue;

  // Contract reads
  const { data: queueLength } = useReadContract({
    address: contractAddress as `0x${string}`,
    abi: ZKFLIX_QUEUE_ABI,
    functionName: 'getQueueLength',
  });

  const { data: nextUser } = useReadContract({
    address: contractAddress as `0x${string}`,
    abi: ZKFLIX_QUEUE_ABI,
    functionName: 'getNextUser',
  });

  const { data: hasActiveSession } = useReadContract({
    address: contractAddress as `0x${string}`,
    abi: ZKFLIX_QUEUE_ABI,
    functionName: 'hasActiveSession',
  });

  const { data: userQueuePosition } = useReadContract({
    address: contractAddress as `0x${string}`,
    abi: ZKFLIX_QUEUE_ABI,
    functionName: 'getQueuePosition',
    args: address ? [address] : undefined,
  });

  // Contract writes
  const { writeContract: joinQueue, data: joinTxHash } = useWriteContract();
  const { writeContract: leaveQueue, data: leaveTxHash } = useWriteContract();

  // Wait for transactions
  const { isLoading: isJoining } = useWaitForTransactionReceipt({
    hash: joinTxHash,
  });
  const { isLoading: isLeaving } = useWaitForTransactionReceipt({
    hash: leaveTxHash,
  });

  useEffect(() => {
    if (userQueuePosition !== undefined) {
      const position = Number(userQueuePosition);
      setIsInQueue(position < Number.MAX_SAFE_INTEGER);
      setQueuePosition(position < Number.MAX_SAFE_INTEGER ? position : null);
    }
  }, [userQueuePosition]);

  const handleJoinQueue = async () => {
    if (!contractAddress || !address) return;
    
    try {
      setError('');
      joinQueue({
        address: contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        functionName: 'joinQueue',
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to join queue');
    }
  };

  const handleLeaveQueue = async () => {
    if (!contractAddress) return;
    
    try {
      setError('');
      leaveQueue({
        address: contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        functionName: 'leaveQueue',
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to leave queue');
    }
  };


  const handleRequestSession = async () => {
    if (!contractAddress || !address) return;
    
    try {
      setError('');
      setIsGeneratingProof(true);
      
      // Step 1: User calls smart contract directly to request session
      // Use dummy proof hash since this is POC without real ZK proofs
      const dummyProofHash = '0x0000000000000000000000000000000000000000000000000000000000000000';
      
      const { writeContract } = await import('wagmi/actions');
      const { baseSepolia } = await import('wagmi/chains');
      const { config } = await import('@/lib/web3-config');
      
      const hash = await writeContract(config, {
        address: contractAddress as `0x${string}`,
        abi: ZKFLIX_QUEUE_ABI,
        functionName: 'requestSession',
        args: [dummyProofHash as `0x${string}`],
      });

      // Step 2: After contract call succeeds, notify TEE backend to create Netflix session
      const response = await fetch('/api/tee/queue/session-created', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userAddress: address,
          transactionHash: hash,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('TEE backend notification failed:', errorText);
        setError(`TEE backend error: ${errorText}`);
        return;
      }

      // Get session token from response
      const result = await response.json();
      
      if (result.success && result.sessionToken) {
        // Store session token for service worker
        localStorage.setItem('zkflix_session_token', result.sessionToken);
        localStorage.setItem('zkflix_session_id', result.sessionId);
        localStorage.setItem('zkflix_session_expires', result.expiresAt.toString());
        
        // Send token to service worker
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({
            type: 'SET_SESSION_TOKEN',
            token: result.sessionToken,
          });
        }
        
        // Show success message with session info
        alert(`Netflix session created successfully!\nSession ID: ${result.sessionId}\nValid until: ${new Date(result.expiresAt).toLocaleString()}`);
        
        // Redirect to Netflix page
        window.location.href = '/netflix';
      } else {
        setError('Failed to create Netflix session');
      }
      
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to request session');
    } finally {
      setIsGeneratingProof(false);
    }
  };

  if (!isConnected) {
    return (
      <Card className="w-full max-w-md mx-auto">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Netflix Queue
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center space-y-4">
            <p className="text-muted-foreground">
              Connect your wallet using the button in the header to join the Netflix access queue
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const isNextInLine = nextUser === address;

  return (
    <div className="space-y-4">
      {/* Queue Status Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Netflix Queue
            </span>
            <span className="text-sm font-normal text-muted-foreground">
              {queueLength ? `${queueLength} users` : '0 users'}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Queue Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center p-3 bg-muted/50 rounded-lg">
              <div className="text-2xl font-bold text-primary">
                {queuePosition !== null ? queuePosition + 1 : '-'}
              </div>
              <div className="text-sm text-muted-foreground">Your Position</div>
            </div>
            <div className="text-center p-3 bg-muted/50 rounded-lg">
              <div className="text-2xl font-bold text-orange-500">
                {hasActiveSession ? 'Busy' : 'Available'}
              </div>
              <div className="text-sm text-muted-foreground">Netflix Access</div>
            </div>
          </div>

          {/* Status Messages */}
          {isNextInLine && (
            <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span className="text-sm text-green-600">It&apos;s your turn!</span>
            </div>
          )}

          {hasActiveSession && !isNextInLine && (
            <div className="flex items-center gap-2 p-3 bg-orange-500/10 border border-orange-500/20 rounded-lg">
              <Clock className="h-4 w-4 text-orange-500" />
              <span className="text-sm text-orange-600">Someone is currently using Netflix</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
              <AlertCircle className="h-4 w-4 text-red-500" />
              <span className="text-sm text-red-600">{error}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Queue Actions Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5" />
            Queue Actions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!isInQueue ? (
            <Button
              onClick={handleJoinQueue}
              disabled={isJoining}
              className="w-full"
            >
              {isJoining ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Joining Queue...
                </>
              ) : (
                'Join Queue'
              )}
            </Button>
          ) : (
            <div className="space-y-2">
              <Button
                onClick={handleLeaveQueue}
                variant="outline"
                disabled={isLeaving}
                className="w-full"
              >
                {isLeaving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Leaving Queue...
                  </>
                ) : (
                  'Leave Queue'
                )}
              </Button>

              {isNextInLine && (
                <Button
                  onClick={handleRequestSession}
                  disabled={isGeneratingProof}
                  className="w-full bg-green-600 hover:bg-green-700"
                >
                  {isGeneratingProof ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Creating Netflix Session...
                    </>
                  ) : (
                    'Start Netflix Session'
                  )}
                </Button>
              )}
            </div>
          )}

        </CardContent>
      </Card>

      {/* Connected Wallet Info */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              <span className="text-sm">Connected</span>
            </div>
            <div className="text-xs text-muted-foreground">
              {address?.slice(0, 6)}...{address?.slice(-4)}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}