const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
    img.src = url;
  });
}

export async function compressImageFile(file, { maxSize = 640, quality = 0.85, maxOutputBytes = 900 * 1024 } = {}) {
  if (!file) throw new Error('No image file selected.');
  if (!file.type || !file.type.startsWith('image/') || !ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Please select a valid image file (PNG, JPG, WebP, GIF, or SVG).');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image is too large. Please choose an image smaller than 10 MB.');
  }

  if (file.type === 'image/svg+xml') {
    const dataUrl = await readFileAsDataUrl(file);
    return { dataUrl, width: 0, height: 0, size: file.size };
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    let width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    let height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    let q = quality;
    let dataUrl = '';
    for (let attempt = 0; attempt < 8; attempt++) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      let candidate = canvas.toDataURL('image/webp', q);
      if (!candidate.startsWith('data:image/webp')) {
        candidate = canvas.toDataURL('image/png');
      }
      dataUrl = candidate;
      const approxBytes = Math.round((dataUrl.length * 3) / 4);
      if (approxBytes <= maxOutputBytes || width <= 96 || height <= 96) break;
      if (q > 0.55) q -= 0.12;
      else {
        width = Math.max(64, Math.round(width * 0.8));
        height = Math.max(64, Math.round(height * 0.8));
      }
    }

    return { dataUrl, width, height, size: Math.round((dataUrl.length * 3) / 4) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
