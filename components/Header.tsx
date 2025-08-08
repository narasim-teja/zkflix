'use client';

import { useState } from 'react';
import { useAccount } from 'wagmi';
import { DynamicWidget } from '@dynamic-labs/sdk-react-core';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Wallet, LogOut, Home, User } from 'lucide-react';
import Link from 'next/link';

export default function Header() {
  const { address, isConnected } = useAccount();
  const [isExpanded, setIsExpanded] = useState(false);

  const handleLogout = () => {
    // Clear session storage
    localStorage.removeItem('zkflix_session_token');
    localStorage.removeItem('zkflix_session_id');
    localStorage.removeItem('zkflix_session_expires');
    
    // Navigate to home
    window.location.href = '/';
  };

  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between">
        {/* Logo/Brand */}
        <div className="flex items-center space-x-2">
          <Link href="/" className="flex items-center space-x-2">
            <div className="text-xl font-bold gradient-text">zkflix</div>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center space-x-4">
          <Link href="/">
            <Button variant="ghost" size="sm">
              <Home className="h-4 w-4 mr-2" />
              Home
            </Button>
          </Link>
          {isConnected && (
            <Link href="/netflix">
              <Button variant="ghost" size="sm">
                Netflix
              </Button>
            </Link>
          )}
        </nav>

        {/* Wallet Connection */}
        <div className="flex items-center space-x-2">
          {isConnected ? (
            <div className="flex items-center space-x-2">
              {/* Connected wallet info */}
              <Card className="hidden sm:block">
                <CardContent className="p-2">
                  <div className="flex items-center space-x-2 text-xs">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <span className="font-mono">
                      {address?.slice(0, 6)}...{address?.slice(-4)}
                    </span>
                  </div>
                </CardContent>
              </Card>
              
              {/* Mobile wallet display */}
              <Button
                variant="ghost"
                size="sm"
                className="sm:hidden"
                onClick={() => setIsExpanded(!isExpanded)}
              >
                <User className="h-4 w-4" />
              </Button>

              {/* Logout button */}
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="hidden sm:flex"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Logout
              </Button>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <Wallet className="h-4 w-4" />
              <DynamicWidget 
                variant="modal"
                innerButtonComponent="Connect Wallet"
                buttonClassName="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground shadow hover:bg-primary/90 h-8 px-3 py-1"
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile expanded menu */}
      {isExpanded && isConnected && (
        <div className="border-t sm:hidden">
          <div className="container py-2 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Connected:</span>
              <span className="font-mono text-xs">
                {address?.slice(0, 10)}...{address?.slice(-6)}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="w-full"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}