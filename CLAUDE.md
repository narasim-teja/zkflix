# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

zkflix is a proof-of-concept Progressive Web App (PWA) that demonstrates service worker capabilities by attempting to create a decentralized wrapper for Netflix. Built with Next.js 15 and TypeScript, it showcases request interception and modification techniques, though Netflix's iframe protection measures may prevent full functionality.

## Key Commands

```bash
# Development
bun run dev      # Starts development server with Turbopack on http://localhost:3000

# Production
bun run build    # Creates optimized production build
bun run start    # Runs production server

# Code Quality
bun run lint     # Runs ESLint with Next.js configuration
```

## Architecture

The project uses Next.js App Router with the following structure:

- **Service Worker Architecture**: The core functionality relies on `public/sw.js` which intercepts Netflix requests and attempts to remove security headers (X-Frame-Options, CSP). The service worker is registered via `NetflixWrapper.tsx`.

- **Component Flow**: 
  1. Landing page (`app/page.tsx`) → User clicks "Go to Netflix"
  2. Netflix page (`app/netflix/page.tsx`) → Renders `NetflixWrapper` component
  3. `NetflixWrapper` → Registers service worker and displays Netflix in iframe

- **Critical Implementation Details**:
  - All Netflix-related components must use `'use client'` directive
  - Service worker registration happens on component mount
  - The iframe requires comprehensive sandbox permissions for functionality
  - CORS and credential handling are managed by the service worker

## Technology Stack

- **Framework**: Next.js 15.4.6 with App Router
- **Language**: TypeScript with strict mode
- **Styling**: Tailwind CSS v4 with PostCSS
- **UI Components**: Uses CVA (class-variance-authority) for variant-based styling
- **Icons**: Lucide React for UI icons

## Development Guidelines

When modifying this codebase:

1. **Service Worker Changes**: Any modifications to `public/sw.js` require clearing browser cache and re-registering the service worker. Test in incognito mode for clean state.

2. **Type Safety**: The project uses TypeScript strict mode. All new code must be properly typed. Path alias `@/*` is configured for imports from the root directory.

3. **Component Patterns**: 
   - Use `'use client'` for any component that needs browser APIs or state
   - Utilize the `cn()` utility from `lib/utils.ts` for className merging
   - Follow the existing pattern of explicit error handling in async operations

4. **PWA Considerations**: Changes to PWA behavior require updating both `public/manifest.json` and the service worker. The app is configured for standalone display mode.

5. **TEE Integration**: 
   - The TEE backend must be running on port 3001 for authenticated Netflix access
   - Service Worker v4.0+ includes TEE session token support
   - Use `TEEIntegration` component to manage sessions
   - Environment variables: `TEE_ENABLED=true` and `TEE_BACKEND_URL=http://localhost:3001`

## Known Limitations

- Netflix actively blocks iframe embedding through multiple security headers
- The service worker approach may not work on all browsers or network configurations
- Some Netflix features may not function properly even if the iframe loads