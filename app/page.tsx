import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Play, Shield, Users, Clock } from 'lucide-react';
import QueueManager from '@/components/QueueManager';

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-background to-muted/20">
      <div className="container mx-auto px-4 py-16">
        {/* Hero Section */}
        <div className="text-center mb-16">
          <h1 className="text-5xl font-bold mb-4 bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
            zkflix
          </h1>
          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            A decentralized Netflix wrapper powered by service workers, bringing Web3 capabilities to streaming
          </p>
          <div className="mb-8">
            <QueueManager />
          </div>
          <Link href="/netflix">
            <Button size="lg" variant="outline" className="gap-2">
              <Play className="h-5 w-5" />
              Go to Netflix (requires session)
            </Button>
          </Link>
        </div>

        {/* Features Section */}
        <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto mb-16">
          <div className="bg-card p-6 rounded-lg border">
            <Shield className="h-10 w-10 text-primary mb-4" />
            <h3 className="text-lg font-semibold mb-2">Service Worker Technology</h3>
            <p className="text-sm text-muted-foreground">
              Advanced request interception and modification for seamless Netflix integration
            </p>
          </div>
          <div className="bg-card p-6 rounded-lg border">
            <Users className="h-10 w-10 text-primary mb-4" />
            <h3 className="text-lg font-semibold mb-2">Decentralized Queue</h3>
            <p className="text-sm text-muted-foreground">
              Fair access through blockchain-based queuing system (coming soon)
            </p>
          </div>
          <div className="bg-card p-6 rounded-lg border">
            <Clock className="h-10 w-10 text-primary mb-4" />
            <h3 className="text-lg font-semibold mb-2">Session Management</h3>
            <p className="text-sm text-muted-foreground">
              24-hour sessions with ZK proofs for privacy-preserving verification
            </p>
          </div>
        </div>

        {/* POC Notice */}
        <div className="bg-muted/50 border border-muted-foreground/20 rounded-lg p-6 max-w-2xl mx-auto">
          <h2 className="text-lg font-semibold mb-2">Proof of Concept</h2>
          <p className="text-sm text-muted-foreground mb-4">
            This is a technical demonstration of service worker capabilities for content wrapping. 
            Netflix may block iframe embedding due to security policies.
          </p>
          <p className="text-sm text-muted-foreground">
            Future versions will include:
          </p>
          <ul className="list-disc list-inside text-sm text-muted-foreground mt-2 space-y-1">
            <li>TEE (Trusted Execution Environment) for secure credential management</li>
            <li>Smart contracts on Base chain for queue management</li>
            <li>ZK proofs using Succinct SP1 for session verification</li>
            <li>Full PWA support with offline capabilities</li>
          </ul>
        </div>
      </div>
    </main>
  );
}