import { NextRequest, NextResponse } from 'next/server';

const TEE_BACKEND_URL = process.env.TEE_BACKEND_URL || 'http://localhost:3001';

export async function GET(request: NextRequest) {
  console.log('[TEE Content] Fetching Netflix content via TEE backend');
  
  const sessionToken = request.cookies.get('tee_session_token')?.value;
  
  if (!sessionToken) {
    return new Response('No session token', { status: 401 });
  }
  
  try {
    // Create a custom TEE endpoint that fetches and processes Netflix content
    const teeResponse = await fetch(`${TEE_BACKEND_URL}/api/tee/netflix/content`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${sessionToken}`
      },
      body: JSON.stringify({
        action: 'fetch-browse-data',
        options: {
          extractImages: true,
          extractTitles: true,
          extractMetadata: true
        }
      })
    });
    
    if (!teeResponse.ok) {
      // Fallback: try direct cookie approach
      const cookieResponse = await fetch(`${TEE_BACKEND_URL}/api/tee/proxy/cookies/www.netflix.com`, {
        headers: {
          'Authorization': `Bearer ${sessionToken}`
        }
      });
      
      if (cookieResponse.ok) {
        const { cookieHeader } = await cookieResponse.json();
        
        // Use Playwright in TEE to navigate and extract content
        const extractResponse = await fetch(`${TEE_BACKEND_URL}/api/tee/extract`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sessionToken}`
          },
          body: JSON.stringify({
            url: 'https://www.netflix.com/browse',
            cookies: cookieHeader,
            extract: ['images', 'titles', 'links']
          })
        });
        
        if (extractResponse.ok) {
          const data = await extractResponse.json();
          return NextResponse.json({
            success: true,
            content: data
          });
        }
      }
    }
    
    const data = await teeResponse.json();
    
    // Create a simplified Netflix-like interface with the extracted content
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Netflix Content - zkflix</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #141414;
      color: #e5e5e5;
      font-family: 'Helvetica Neue', Arial, sans-serif;
      overflow-x: hidden;
    }
    .header {
      background: rgba(0,0,0,0.7);
      padding: 20px 50px;
      position: fixed;
      width: 100%;
      top: 0;
      z-index: 1000;
      backdrop-filter: blur(10px);
    }
    .logo {
      color: #e50914;
      font-size: 28px;
      font-weight: bold;
    }
    .container {
      padding: 100px 50px 50px;
      max-width: 1400px;
      margin: 0 auto;
    }
    .hero {
      height: 500px;
      background: linear-gradient(to bottom, transparent 70%, #141414), 
                  url('${data.heroImage || ''}') center/cover;
      display: flex;
      align-items: flex-end;
      padding: 50px;
      margin: -100px -50px 50px;
    }
    .hero-content h1 {
      font-size: 48px;
      margin-bottom: 20px;
    }
    .hero-content p {
      font-size: 18px;
      max-width: 600px;
      margin-bottom: 30px;
    }
    .btn {
      background: #e50914;
      color: white;
      border: none;
      padding: 12px 30px;
      font-size: 16px;
      border-radius: 4px;
      cursor: pointer;
      margin-right: 10px;
    }
    .btn:hover { background: #f40612; }
    .row {
      margin-bottom: 40px;
    }
    .row h2 {
      font-size: 20px;
      margin-bottom: 15px;
    }
    .slider {
      display: flex;
      gap: 10px;
      overflow-x: auto;
      padding-bottom: 10px;
    }
    .slider::-webkit-scrollbar {
      height: 8px;
    }
    .slider::-webkit-scrollbar-track {
      background: #333;
    }
    .slider::-webkit-scrollbar-thumb {
      background: #666;
      border-radius: 4px;
    }
    .card {
      min-width: 200px;
      height: 112px;
      background: #222;
      border-radius: 4px;
      overflow: hidden;
      cursor: pointer;
      transition: transform 0.2s;
      position: relative;
    }
    .card:hover {
      transform: scale(1.05);
      z-index: 10;
    }
    .card img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .card-title {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      padding: 10px;
      background: linear-gradient(to top, rgba(0,0,0,0.9), transparent);
      font-size: 14px;
    }
    .loading {
      text-align: center;
      padding: 100px;
    }
    .error {
      background: #222;
      padding: 20px;
      border-radius: 8px;
      margin: 20px 0;
      border-left: 4px solid #e50914;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">NETFLIX via zkflix</div>
  </div>
  
  <div class="container">
    ${data.success ? `
      <div class="hero">
        <div class="hero-content">
          <h1>${data.heroTitle || 'Welcome to Netflix'}</h1>
          <p>${data.heroDescription || 'Unlimited movies, TV shows, and more.'}</p>
          <button class="btn">Play</button>
          <button class="btn" style="background: #6c757d;">More Info</button>
        </div>
      </div>
      
      ${data.categories?.map((category: any) => `
        <div class="row">
          <h2>${category.name}</h2>
          <div class="slider">
            ${category.items?.map((item: any) => `
              <div class="card">
                ${item.image ? `<img src="${item.image}" alt="${item.title}">` : ''}
                <div class="card-title">${item.title}</div>
              </div>
            `).join('') || '<p>No content available</p>'}
          </div>
        </div>
      `).join('') || '<p>Loading categories...</p>'}
    ` : `
      <div class="error">
        <h2>Content Loading Failed</h2>
        <p>${data.error || 'Unable to fetch Netflix content. Please ensure you are logged in.'}</p>
      </div>
    `}
  </div>
  
  <script>
    // Add click handlers for cards
    document.querySelectorAll('.card').forEach(card => {
      card.addEventListener('click', () => {
        console.log('Card clicked:', card.querySelector('.card-title').textContent);
        // In a real implementation, this would navigate to the content
      });
    });
  </script>
</body>
</html>
    `;
    
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      }
    });
    
  } catch (error) {
    console.error('[TEE Content] Error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}