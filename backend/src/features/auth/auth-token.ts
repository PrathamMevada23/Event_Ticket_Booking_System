import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

const algorithm = 'HS256';
const issuer = 'event-booking-api';
const audience = 'event-booking-client';
export const lifetimeSeconds = 3600;

const identityClaims = z.object({
  sub: z.uuid(),
  role: z.enum(['customer', 'admin']),
  iat: z.number(),
  exp: z.number(),
});

export type Role = z.infer<typeof identityClaims>['role'];

export function signAccessToken(
  user: { id: string; role: Role },
  jwtSecret: string,
) {
  const issuedAt = Math.floor(Date.now() / 1000);
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: algorithm })
    .setSubject(user.id)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + lifetimeSeconds)
    .sign(new TextEncoder().encode(jwtSecret));
}

export async function verifyAccessToken(token: string, jwtSecret: string) {
  const { payload } = await jwtVerify(
    token,
    new TextEncoder().encode(jwtSecret),
    {
      algorithms: [algorithm],
      issuer,
      audience,
      requiredClaims: ['sub', 'role', 'iat', 'exp'],
    },
  );
  const { sub, role, exp } = identityClaims.parse(payload);
  return { userId: sub, role, exp };
}
