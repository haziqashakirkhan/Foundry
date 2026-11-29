// The browser talks to Next.js only; /api/* is proxied to the FastAPI backend (no CORS setup needed).
const API = process.env.API_URL || 'http://127.0.0.1:8000'

export default {
  experimental: { proxyTimeout: 120000 },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API}/api/:path*` }]
  },
}
