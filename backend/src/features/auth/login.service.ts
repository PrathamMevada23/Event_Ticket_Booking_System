import { verify } from 'argon2';
import { signAccessToken } from './auth-token.js';
import type { createLoginRepository } from './login.repository.js';

// The input used to generate this hash was discarded. Match registration's work factors.
const unknownAccountHash =
  '$argon2id$v=19$m=19456,t=2,p=1$Y1zvmARn2YSLAEiRXb2j7w$hywkZgTrl+iKbLf7Alv55FAUBXbOoIoWpbZwKXxejz8';

export async function loginUser(
  { email, password }: { email: string; password: string },
  findUser: ReturnType<typeof createLoginRepository>,
  jwtSecret: string,
) {
  const user = await findUser(email);
  const verified = await verify(
    user?.password_hash ?? unknownAccountHash,
    password,
  );
  if (!user || !verified) {
    return null;
  }
  return signAccessToken(user, jwtSecret);
}
