interface ProxyContext {
  request: Request;
  env: {
    RENDER_ORIGIN?: string;
    COUNTERFOIL_PROXY_SECRET?: string;
  };
}

const requestHeaders = [
  'Accept',
  'Authorization',
  'Content-Type',
  'Cookie',
  'Origin',
  'X-Counterfoil',
  'X-Counterfoil-Price',
];
const responseHeaders = new Set([
  'allow',
  'content-encoding',
  'content-type',
  'ratelimit',
  'ratelimit-policy',
  'retry-after',
  'set-cookie',
  'www-authenticate',
  'x-content-type-options',
  'referrer-policy',
  'x-frame-options',
]);

function disableCaching(headers: Headers) {
  headers.set('Cache-Control', 'no-store');
  headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
}

function errorResponse(status: number, error: string) {
  const response = Response.json({ error }, { status });
  disableCaching(response.headers);
  return response;
}

export async function onRequest({
  request,
  env,
}: ProxyContext): Promise<Response> {
  const incoming = new URL(request.url);
  if (incoming.pathname !== '/api' && !incoming.pathname.startsWith('/api/'))
    return errorResponse(404, 'Not found');

  const { RENDER_ORIGIN: origin, COUNTERFOIL_PROXY_SECRET: secret } = env;
  if (
    !origin ||
    !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin) ||
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret)
  )
    return errorResponse(503, 'API unavailable');

  // Assign path and query separately so user input cannot replace the authority.
  const target = new URL(origin);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const headers = new Headers();
  for (const name of requestHeaders) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  headers.set('X-Counterfoil-Proxy-Secret', secret);
  const clientIp = request.headers.get('CF-Connecting-IP');
  if (clientIp) headers.set('X-Counterfoil-Client-IP', clientIp);

  try {
    const options = {
      method: request.method,
      headers,
      body: request.body,
      duplex: 'half',
      cache: 'no-store',
      redirect: 'manual',
    } as const;
    const upstream = await fetch(target, options);
    // This API has no redirects. Never forward a Location or follow one with credentials.
    if (
      upstream.status >= 300 &&
      upstream.status < 400 &&
      upstream.status !== 304
    ) {
      await upstream.body?.cancel();
      return errorResponse(502, 'Unexpected API redirect');
    }
    const outgoing = new Headers(upstream.headers);
    for (const name of [...outgoing.keys()]) {
      if (!responseHeaders.has(name)) outgoing.delete(name);
    }
    disableCaching(outgoing);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: outgoing,
    });
  } catch {
    return errorResponse(502, 'API unavailable');
  }
}
