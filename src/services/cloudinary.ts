import { env } from '@/config/env';

export const uploadsConfigured = !!(env.cloudName && env.uploadPreset);
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX = 3 * 1024 * 1024;

/** Unsigned upload of PUBLIC images only. Also restrict formats and size in the Cloudinary preset. */
export async function uploadImage(file: File): Promise<string> {
  if (!uploadsConfigured) throw new Error('Image uploads are not configured yet (see the setup guide).');
  if (!TYPES.includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.');
  if (file.size > MAX) throw new Error('The image must be 3 MB or smaller.');
  const body = new FormData();
  body.append('file', file);
  body.append('upload_preset', env.uploadPreset!);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudName}/image/upload`, { method: 'POST', body });
  if (!res.ok) throw new Error('Upload failed. Check the Cloudinary preset.');
  return (await res.json()).secure_url as string;
}
