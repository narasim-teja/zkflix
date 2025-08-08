# zkflix TEE Backend

Secure Netflix credential management and session handling using Trusted Execution Environment (simulated for development).

## Features

- 🔐 **Secure Credential Storage** - AES-256-GCM encryption for Netflix credentials
- 🎭 **Playwright Automation** - Automated Netflix login with anti-detection
- 🍪 **Session Management** - 24-hour session tracking with cookie handling
- 🔑 **JWT Authentication** - Secure API access with token-based auth
- 🚦 **Rate Limiting** - Protection against abuse
- 📊 **Monitoring** - Comprehensive logging and stats

## Prerequisites

- Bun 1.0+
- Docker (optional)
- Netflix account for testing

## Installation

1. Clone the repository:
```bash
cd zkflix/tee-backend
```

2. Install dependencies:
```bash
bun install
bunx playwright install chromium
```

3. Create `.env` file:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Generate encryption key:
```bash
# Generate a 32-byte hex key
bun -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Add to ENCRYPTION_KEY in .env
```

## Development

### Run locally:
```bash
bun run dev
```

### Run with Docker:
```bash
docker-compose up --build
```

### Test endpoints:
```bash
# Health check
curl http://localhost:3001/health

# Store credentials (development only)
curl -X POST http://localhost:3001/api/tee/auth/credentials \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "email": "test@example.com",
    "password": "password"
  }'

# Create session
curl -X POST http://localhost:3001/api/tee/auth/session/create \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123"
  }'
```

## API Endpoints

### Authentication

- `POST /api/tee/auth/credentials` - Store Netflix credentials
- `POST /api/tee/auth/session/create` - Create new session
- `POST /api/tee/auth/session/refresh` - Refresh existing session
- `POST /api/tee/auth/session/end` - End session
- `GET /api/tee/auth/stats` - Get TEE statistics

### Proxy

- `POST /api/tee/proxy/request` - Make authenticated Netflix request
- `GET /api/tee/proxy/cookies/:domain` - Get cookies for domain

## Architecture

```
TEE Backend
├── Credential Storage (Encrypted)
├── Netflix Auth (Playwright)
├── Session Manager
├── API Server (Express)
└── Security Layer (JWT + Rate Limit)
```

## Security

- Credentials encrypted with AES-256-GCM
- JWT tokens for API authentication
- Rate limiting on all endpoints
- Secure storage with restricted permissions
- Anti-detection measures for browser automation

## Production Deployment

In production, this service should run in a real TEE environment like:
- Intel SGX
- Phala Network
- AWS Nitro Enclaves

## Troubleshooting

### Browser not launching
```bash
# Install missing dependencies
sudo apt-get update
sudo apt-get install -y libgbm1 libxss1
```

### Session creation fails
- Check Netflix credentials are correct
- Ensure no 2FA is enabled (or implement 2FA handling)
- Check browser logs in `logs/` directory

### Docker display issues
For non-headless browser in Docker, enable X11 forwarding:
```bash
xhost +local:docker
docker-compose up
```

## Integration with zkflix

The TEE backend integrates with the main zkflix proxy:

1. User requests session through frontend
2. TEE validates queue position (future: smart contract)
3. TEE creates authenticated Netflix session
4. Proxy uses TEE cookies for Netflix requests
5. User gets authenticated Netflix content

## License

MIT