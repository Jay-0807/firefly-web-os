import { env } from '@/lib/env';
import { apiOk } from '@/lib/api-server';

// Public endpoint: tells the login page which SSO buttons to render.
// Deliberately only reports booleans — never leaks env values.
export async function GET() {
  return apiOk({
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  });
}
