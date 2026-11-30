import { HeadObjectCommand, ListObjectsV2Command, PutObjectCommand } from 'npm:@aws-sdk/client-s3@^3.800.0';
import { getSignedUrl } from 'npm:@aws-sdk/s3-request-presigner@^3.800.0';
import { authenticate, bucket, client, corsHeaders, jsonResponse, quotaBytes } from '../_shared/tigris.ts';

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  try {
    const userId = await authenticate(request);
    const body = await request.json() as { key?: string; contentType?: string; size?: number };
    if (!body.key || !body.key.startsWith(`${userId}/`) || body.key.includes('..')) {
      return jsonResponse({ error: 'Invalid object key' }, 400, origin);
    }
    const fileSize = body.size;
    if (!body.contentType || typeof fileSize !== 'number' || !Number.isSafeInteger(fileSize) || fileSize <= 0) {
      return jsonResponse({ error: 'Invalid file metadata' }, 400, origin);
    }
    let used = 0;
    let continuationToken: string | undefined;
    do {
      const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: `${userId}/`, ContinuationToken: continuationToken }));
      used += (page.Contents ?? []).reduce((sum, object) => sum + (object.Size ?? 0), 0);
      continuationToken = page.NextContinuationToken;
    } while (continuationToken);
    const previous = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: body.key })).catch((error: { $metadata?: { httpStatusCode?: number } }) => {
      if (error.$metadata?.httpStatusCode === 404) return null;
      throw error;
    });
    if (used - (previous?.ContentLength ?? 0) + fileSize > quotaBytes) {
      return jsonResponse({ error: 'Tigris storage quota exceeded', usedBytes: used, quotaBytes }, 413, origin);
    }
    const command = new PutObjectCommand({ Bucket: bucket, Key: body.key, ContentType: body.contentType, ContentLength: fileSize });
    const url = await getSignedUrl(client, command, { expiresIn: 300 });
    return jsonResponse({ url, key: body.key, method: 'PUT', headers: { 'Content-Type': body.contentType } }, 200, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload signing failed';
    return jsonResponse({ error: message }, message === 'Unauthorized' ? 401 : 400, origin);
  }
});
