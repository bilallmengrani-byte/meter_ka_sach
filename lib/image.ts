/**
 * Browser-only photo preparation. The photo stays in this tab: we decode it,
 * shrink it to a readable size, and send only the JPEG data URL to /api/read.
 * Nothing here writes to storage.
 */

const MAX_SIDE = 1600;
const START_QUALITY = 0.86;
const MIN_QUALITY = 0.56;
const MAX_DATA_URL_CHARS = 2_200_000;
// The read API accepts at most 4 MB of image bytes (about 5.3M base64 chars).
const MAX_SERVER_URL_CHARS = 5_300_000;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("IMAGE_DECODE_FAILED"));
    image.src = src;
  });
}

export async function prepareImageForUpload(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("NOT_AN_IMAGE");
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error("IMAGE_TOO_LARGE");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error("IMAGE_DECODE_FAILED");

    const scale = Math.min(1, MAX_SIDE / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("CANVAS_UNAVAILABLE");

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);

    let quality = START_QUALITY;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > MAX_DATA_URL_CHARS && quality > MIN_QUALITY) {
      quality = Math.max(MIN_QUALITY, quality - 0.08);
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    if (dataUrl.length > MAX_SERVER_URL_CHARS) throw new Error("IMAGE_TOO_LARGE");
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
