export function getAuthConfig(env: NodeJS.ProcessEnv) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret?.trim() || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 bytes');
  }

  return { jwtSecret, appOrigin: resolveOrigin(env) };
}

export const localOrigin = 'http://127.0.0.1:5173';
function resolveOrigin(env: NodeJS.ProcessEnv) {
  const production = env.NODE_ENV === 'production';
  const value = env.APP_ORIGIN ?? (production ? '' : localOrigin);
  const url = URL.parse(value);
  if (
    !url ||
    url.origin !== value ||
    !(
      url.protocol === 'https:' ||
      (!production &&
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  )
    throw new Error(
      'APP_ORIGIN must be an exact HTTPS origin (HTTP only for local development)',
    );
  return value;
}
