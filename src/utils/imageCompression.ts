/**
 * Client-side image compression for Firestore Spark Plan (no Firebase Storage).
 * Resizes images to a safe width and compresses to JPEG data URL under 250 KB
 * so Firestore documents stay well below the 1 MB limit.
 */
export const MAX_PHOTO_DATA_URL_BYTES = 250_000;
export const DEFAULT_MAX_WIDTH = 700;
export const DEFAULT_JPEG_QUALITY = 0.7;

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.ceil((base64.length * 3) / 4);
}

export function isSafePhotoDataUrl(
  dataUrl: string | undefined,
  maxBytes: number = MAX_PHOTO_DATA_URL_BYTES
): boolean {
  if (!dataUrl) return true;
  if (!dataUrl.startsWith('data:image/')) return false;
  return estimateDataUrlBytes(dataUrl) <= maxBytes;
}

export async function compressImageToDataUrl(
  file: File,
  maxWidth: number = DEFAULT_MAX_WIDTH,
  quality: number = DEFAULT_JPEG_QUALITY
): Promise<{ dataUrl: string; sizeBytes: number; width: number; height: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is not supported in this browser.');
    }

    // White background so transparent PNGs compress cleanly as JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let currentQuality = quality;
    let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
    let sizeBytes = estimateDataUrlBytes(dataUrl);

    // Step down quality slightly if still above the 250 KB guard
    while (sizeBytes > MAX_PHOTO_DATA_URL_BYTES && currentQuality > 0.42) {
      currentQuality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
      sizeBytes = estimateDataUrlBytes(dataUrl);
    }

    if (sizeBytes > MAX_PHOTO_DATA_URL_BYTES) {
      throw new Error(
        `Compressed image is still too large (${Math.round(sizeBytes / 1024)} KB). Please use a smaller image or paste an image URL.`
      );
    }

    return { dataUrl, sizeBytes, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
