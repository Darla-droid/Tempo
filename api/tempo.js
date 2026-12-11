import app from '../server.js'

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/api/tempo') {
    const path = url.searchParams.get('tempoPath')
    if (path) req.url = '/api/' + path
  }
  return app(req, res)
}
