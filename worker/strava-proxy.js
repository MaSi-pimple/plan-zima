// Cloudflare Worker – drží Strava client_secret mimo prohlížeč.
// Proměnné prostředí (Settings → Variables): CLIENT_ID, CLIENT_SECRET (secret), ORIGIN (např. https://uzivatel.github.io)
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    const cors = {
      'Access-Control-Allow-Origin': env.ORIGIN,
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    let r;
    if (u.pathname === '/token' || u.pathname === '/refresh') {
      const b = await req.json();
      const body = {
        client_id: env.CLIENT_ID, client_secret: env.CLIENT_SECRET,
        ...(u.pathname === '/token'
          ? { code: b.code, grant_type: 'authorization_code' }
          : { refresh_token: b.refresh_token, grant_type: 'refresh_token' })
      };
      r = await fetch('https://www.strava.com/oauth/token', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
    } else if (u.pathname.startsWith('/api/')) {
      r = await fetch('https://www.strava.com/api/v3' + u.pathname.slice(4) + u.search, {
        headers: { Authorization: req.headers.get('Authorization') || '' }
      });
    } else {
      return new Response('Not found', { status: 404, headers: cors });
    }
    return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
};
