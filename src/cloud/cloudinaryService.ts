import { File } from 'expo-file-system';

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  bytes: number;
  width?: number;
  height?: number;
}

export async function uploadBookCover(uri: string, publicId: string): Promise<CloudinaryUploadResult> {
  const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
  if (!cloudName || !uploadPreset) throw new Error('Cloudinary no está configurado.');

  const form = new FormData();
  form.append('file', new File(uri) as unknown as Blob);
  form.append('upload_preset', uploadPreset);
  form.append('public_id', publicId);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  });
  if (!response.ok) throw new Error(`Cloudinary rechazó la portada (${response.status}).`);
  return response.json() as Promise<CloudinaryUploadResult>;
}
