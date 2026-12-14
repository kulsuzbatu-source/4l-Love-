export interface CoverCropRect {
  sx: number;
  sy: number;
  sWidth: number;
  sHeight: number;
  dx: number;
  dy: number;
  dWidth: number;
  dHeight: number;
}

export interface AspectDimensions {
  width: number;
  height: number;
}

export function computeCoverCropRect(
  srcWidth: number,
  srcHeight: number,
  targetSize: number
): CoverCropRect {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const side = Math.min(safeW, safeH);
  const sx = Math.floor((safeW - side) / 2);
  const sy = Math.floor((safeH - side) / 2);
  return {
    sx,
    sy,
    sWidth: side,
    sHeight: side,
    dx: 0,
    dy: 0,
    dWidth: targetSize,
    dHeight: targetSize,
  };
}

export function computeMaxWidthSize(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number
): AspectDimensions {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  if (safeW <= maxWidth) {
    return { width: Math.round(safeW), height: Math.round(safeH) };
  }
  const scale = maxWidth / safeW;
  return {
    width: Math.round(maxWidth),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Fotoğraf okunamadı.'));
      }
    };
    reader.onerror = () => reject(new Error('Fotoğraf dosyası açılamadı.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Seçilen dosya geçerli bir görsel değil.'));
    img.src = dataUrl;
  });
}

export async function compressAvatarFile(file: File, targetSize = 300): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Lütfen galeriden bir fotoğraf dosyası seç.');
  }
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  const rect = computeCoverCropRect(img.naturalWidth || img.width, img.naturalHeight || img.height, targetSize);

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Görsel işlenemedi.');

  ctx.fillStyle = '#0a0a0f';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(
    img,
    rect.sx,
    rect.sy,
    rect.sWidth,
    rect.sHeight,
    rect.dx,
    rect.dy,
    rect.dWidth,
    rect.dHeight
  );

  let compressed = canvas.toDataURL('image/jpeg', 0.82);
  if (compressed.length > 350000) {
    compressed = canvas.toDataURL('image/jpeg', 0.65);
  }
  return compressed;
}

export async function compressMemoryFile(file: File, maxWidth = 800): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Lütfen galeriden bir fotoğraf dosyası seç.');
  }
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  const dims = computeMaxWidthSize(img.naturalWidth || img.width, img.naturalHeight || img.height, maxWidth);

  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Görsel işlenemedi.');

  ctx.drawImage(img, 0, 0, dims.width, dims.height);

  let compressed = canvas.toDataURL('image/jpeg', 0.8);
  if (compressed.length > 650000) {
    compressed = canvas.toDataURL('image/jpeg', 0.62);
  }
  return compressed;
}
