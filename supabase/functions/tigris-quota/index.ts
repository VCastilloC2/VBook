import { ListObjectsV2Command } from 'npm:@aws-sdk/client-s3@^3.800.0';
import { authenticate, bucket, client, corsHeaders, jsonResponse, quotaBytes } from '../_shared/tigris.ts';

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  try {
    const userId = await authenticate(request);
    let usedBytes = 0;
    let continuationToken: string | undefined;
    do {
      const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: `${userId}/`, ContinuationToken: continuationToken }));
      usedBytes += (page.Contents ?? []).reduce((sum, object) => sum + (object.Size ?? 0), 0);
      continuationToken = page.NextContinuationToken;
    } while (continuationToken);
    return jsonResponse({ usedBytes, quotaBytes }, 200, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Quota lookup failed';
    return jsonResponse({ error: message }, message === 'Unauthorized' ? 401 : 400, origin);
  }
});
