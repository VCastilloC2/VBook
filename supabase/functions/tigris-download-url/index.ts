import { GetObjectCommand } from 'npm:@aws-sdk/client-s3@^3.800.0';
import { getSignedUrl } from 'npm:@aws-sdk/s3-request-presigner@^3.800.0';
import { authenticate, bucket, client, corsHeaders, jsonResponse } from '../_shared/tigris.ts';

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  try {
    const userId = await authenticate(request);
    const body = await request.json() as { key?: string };
    if (!body.key || !body.key.startsWith(`${userId}/`) || body.key.includes('..')) {
      return jsonResponse({ error: 'Invalid object key' }, 400, origin);
    }
    const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: body.key }), { expiresIn: 300 });
    return jsonResponse({ url, key: body.key, method: 'GET' }, 200, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Download signing failed';
    return jsonResponse({ error: message }, message === 'Unauthorized' ? 401 : 400, origin);
  }
});