import { Directory, File, Paths, UploadType } from 'expo-file-system';

import { requireSupabase } from './supabase';

/** Tigris S3 credentials stay on a trusted server. This app asks an Edge Function for short-lived signed URLs. */
const TigrisObject = { quotaBytes: 5 * 1024 ** 3 } as const;

export interface TigrisQuota { usedBytes: number; quotaBytes: number; }
export interface SignedObjectUrl { url: string; key: string; method: 'PUT' | 'GET'; headers?: Record<string, string>; }

async function getSignedUrl(action: 'upload' | 'download', input: { key?: string; contentType?: string; size?: number }) {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke<SignedObjectUrl>(`tigris-${action}-url`, { body: input });
  if (error) throw error;
  if (!data?.url || !data.key) throw new Error('La función de respaldo devolvió una URL inválida.');
  return data;
}

export async function uploadToTigris(fileUri: string, key: string, contentType: string, size: number): Promise<string> {
  const signed = await getSignedUrl('upload', { key, contentType, size });
  const result = await new File(fileUri).upload(signed.url, {
    httpMethod: 'PUT',
    uploadType: UploadType.BINARY_CONTENT,
    headers: { 'Content-Type': contentType, ...signed.headers },
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`No se pudo respaldar el libro en Tigris (${result.status}).`);
  }
  return signed.key;
}

export async function getTigrisDownloadUrl(key: string): Promise<string> {
  return (await getSignedUrl('download', { key })).url;
}

export async function downloadFromTigris(key: string, filename: string): Promise<{ uri: string; size: number }> {
  const url = await getTigrisDownloadUrl(key);
  const directory = new Directory(Paths.document, 'books');
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  const safeName = filename.replace(/[^\p{L}\p{N}._-]+/gu, '_');
  const destination = new File(directory, `${Date.now()}-${safeName}`);
  const file = await File.downloadFileAsync(url, destination);
  return { uri: file.uri, size: file.size ?? 0 };
}

export async function getTigrisQuota(): Promise<TigrisQuota> {
  const { data, error } = await requireSupabase().functions.invoke<{ usedBytes: number }>('tigris-quota');
  if (error) throw error;
  const usedBytes = data?.usedBytes;
  if (typeof usedBytes !== 'number' || usedBytes < 0) throw new Error('El servicio de cuota devolvió un valor inválido.');
  return { usedBytes, quotaBytes: TigrisObject.quotaBytes };
}
