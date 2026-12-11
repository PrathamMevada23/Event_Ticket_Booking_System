import { argon2id, hash } from 'argon2';
import type { createRegistrationRepository } from './register.repository.js';

const passwordHashOptions = {
  type: argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export async function registerUser(
  { email, password }: { email: string; password: string },
  insertUser: ReturnType<typeof createRegistrationRepository>,
) {
  const passwordHash = await hash(password, passwordHashOptions);
  return insertUser(email, passwordHash);
}
