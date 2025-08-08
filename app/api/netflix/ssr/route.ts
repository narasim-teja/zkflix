import { NextRequest, NextResponse } from 'next/server';

const TEE_BACKEND_URL = process.env.TEE_BACKEND_URL || 'http://localhost:3001';

export async function GET(request: NextRequest) {
  console.log('[SSR] Netflix server-side rendering request');
  
  // Get session token from cookies
  const sessionToken = request.cookies.get('tee_session_token')?.value;
  
  if (!sessionToken) {
    return new Response('No session token found. Please authenticate first.', { status: 401 });
  }
  
  try {
    // Get Netflix cookies from TEE
    const cookieResponse = await fetch(`${TEE_BACKEND_URL}/api/tee/proxy/cookies/www.netflix.com`, {
      headers: {
        'Authorization': `Bearer ${sessionToken}`
      }
    });
    
    if (!cookieResponse.ok) {
      throw new Error('Failed to get Netflix cookies from TEE');
    }
    
    const { cookieHeader } = await cookieResponse.json();
    console.log('[SSR] Got Netflix cookies');
    
    // Fetch Netflix browse page server-side
    const netflixResponse = await fetch('https://www.netflix.com/browse', {
      headers: {
        'Cookie': cookieHeader,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      }
    });
    
    console.log('[SSR] Netflix response status:', netflixResponse.status);
    
    if (!netflixResponse.ok) {
      throw new Error(`Netflix returned ${netflixResponse.status}`);
    }
    
    const html = await netflixResponse.text();
    
    // Process the HTML to extract and transform content
    console.log('[SSR] Processing HTML...');
    
    // 1. Extract the main content area
    const contentMatch = html.match(/<div[^>]*class="[^"]*mainView[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const mainContent = contentMatch ? contentMatch[0] : '';
    
    // 2. Extract embedded data
    const reactContextMatch = html.match(/window\.\$reactContext\s*=\s*({[^}]+});/);
    const netflixDataMatch = html.match(/window\.netflix\s*=\s*({[^}]+});/);
    
    // 3. Create a custom SSR page that displays Netflix content
    const ssrHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Netflix via zkflix SSR</title>
  <style>
    body {
      margin: 0;
      background: #141414;
      color: white;
      font-family: Arial, sans-serif;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
      padding: 20px;
    }
    .status {
      background: #222;
      padding: 15px;
      border-radius: 5px;
      margin-bottom: 20px;
    }
    .content-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 20px;
      margin-top: 20px;
    }
    .movie-card {
      background: #333;
      border-radius: 4px;
      overflow: hidden;
      cursor: pointer;
      transition: transform 0.2s;
    }
    .movie-card:hover {
      transform: scale(1.05);
    }
    .movie-card img {
      width: 100%;
      height: auto;
    }
    .debug {
      background: #1a1a1a;
      padding: 10px;
      border-radius: 4px;
      margin-top: 20px;
      font-family: monospace;
      font-size: 12px;
      overflow-x: auto;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Netflix Content (Server-Side Rendered)</h1>
    
    <div class="status">
      <p>✅ Successfully fetched Netflix content server-side</p>
      <p>HTML size: ${html.length} bytes</p>
      <p>Contains billboard: ${html.includes('billboard')}</p>
      <p>Contains slider: ${html.includes('slider')}</p>
      <p>Contains movie data: ${html.includes('"__typename":"Video"')}</p>
    </div>
    
    <div class="content-area">
      ${mainContent || '<p>Main content extraction failed. Trying alternative approach...</p>'}
    </div>
    
    <div class="debug">
      <h3>Debug Information</h3>
      <p>React Context Found: ${!!reactContextMatch}</p>
      <p>Netflix Data Found: ${!!netflixDataMatch}</p>
      <p>Page Title: ${html.match(/<title>([^<]+)<\/title>/)?.[1] || 'No title'}</p>
    </div>
    
    <script>
      // Extract and display any movie data found in the page
      const extractMovieData = () => {
        const scripts = document.querySelectorAll('script');
        scripts.forEach(script => {
          if (script.textContent.includes('"__typename":"Video"')) {
            try {
              // Try to parse and extract movie data
              const matches = script.textContent.match(/"title":"([^"]+)"/g) || [];
              if (matches.length > 0) {
                console.log('Found movie titles:', matches);
                
                const contentGrid = document.createElement('div');
                contentGrid.className = 'content-grid';
                
                matches.slice(0, 10).forEach(match => {
                  const title = match.replace(/"title":"/, '').replace(/"$/, '');
                  const card = document.createElement('div');
                  card.className = 'movie-card';
                  card.innerHTML = '<div style="padding: 20px; text-align: center;">' + title + '</div>';
                  contentGrid.appendChild(card);
                });
                
                document.querySelector('.content-area').appendChild(contentGrid);
              }
            } catch (e) {
              console.error('Error extracting movie data:', e);
            }
          }
        });
      };
      
      // Try to extract data when page loads
      window.addEventListener('load', extractMovieData);
    </script>
  </div>
</body>
</html>
    `;
    
    return new Response(ssrHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      }
    });
    
  } catch (error) {
    console.error('[SSR] Error:', error);
    
    return new Response(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>SSR Error</title>
        <style>
          body { background: #141414; color: white; font-family: Arial; padding: 40px; }
          .error { background: #222; padding: 20px; border-radius: 5px; max-width: 600px; margin: 0 auto; }
          h1 { color: #e50914; }
        </style>
      </head>
      <body>
        <div class="error">
          <h1>Server-Side Rendering Failed</h1>
          <p>${error instanceof Error ? error.message : 'Unknown error'}</p>
          <p>This approach attempted to fetch Netflix content server-side and render it, but Netflix's protection measures prevented it.</p>
        </div>
      </body>
      </html>
    `, {
      status: 500,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
}