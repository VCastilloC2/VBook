import { S3Client } from 'npm:@aws-sdk/client-s3@^3.800.0';

export const quotaBytes = 5 * 1024 ** 3;
export const bucket = requiredEnv('TIGRIS_BUCKET');
export const client = new S3Client({
  region: 'auto',
  endpoint: requiredEnv('TIGRIS_ENDPOINT'),
  credentials: {
    accessKeyId: requiredEnv('TIGRIS_ACCESS_KEY_ID'),
    secretAccessKey: requiredEnv('TIGRIS_SECRET_ACCESS_KEY'),
  },
});

export function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing server secret: ${name}`);
  return value;
}

export function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin ?? '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export async function authenticate(request: Request): Promise<string> {
  const authorization = request.headers.get('authorization');
  const token = authorization?.replace(/^Bearer\s+/i, '');
  if (!token) throw new Error('Unauthorized');
  const response = await fetch(`${requiredEnv('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: requiredEnv('SUPABASE_ANON_KEY') },
  });
  if (!response.ok) throw new Error('Unauthorized');
  const user = await response.json() as { id?: string };
  if (!user.id) throw new Error('Unauthorized');
  return user.id;
}

export function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  });
}
