export function getAuthConfig(env: NodeJS.ProcessEnv) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret?.trim() || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 bytes');
  }

  return { jwtSecret };
}
