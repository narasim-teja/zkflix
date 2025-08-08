import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userAddress, transactionHash } = body;

    if (!userAddress || !transactionHash) {
      return NextResponse.json(
        { error: 'userAddress and transactionHash are required' },
        { status: 400 }
      );
    }

    // Get TEE backend URL from environment
    const teeBackendUrl = process.env.TEE_BACKEND_URL || process.env.NEXT_PUBLIC_TEE_BACKEND_URL || 'http://localhost:3001';

    // Notify TEE backend that user has successfully requested session on blockchain
    const response = await fetch(`${teeBackendUrl}/api/tee/queue/session-created`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        userAddress,
        transactionHash,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('TEE backend session creation failed:', errorText);
      return NextResponse.json(
        { error: 'Failed to create Netflix session', details: errorText },
        { status: response.status }
      );
    }

    const result = await response.json();
    return NextResponse.json(result);

  } catch (error) {
    console.error('Error in session-created handler:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}