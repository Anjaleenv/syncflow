const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_BYTES = 60_000;

/** Decode, center-crop and resize locally before sending an avatar to the server. */
export async function prepareAvatar(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Choose a PNG, JPG or WebP image.");
  }
  if (!file.size || file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Choose an image smaller than 5 MB.");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("This image could not be opened. Try a different photo.");
    }
    if (
      !image.naturalWidth ||
      !image.naturalHeight ||
      image.naturalWidth * image.naturalHeight > 40_000_000
    ) {
      throw new Error("Choose an image under 40 megapixels.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error("Image processing is unavailable in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 256, 256);
    context.imageSmoothingQuality = "high";
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(
      image,
      (image.naturalWidth - size) / 2,
      (image.naturalHeight - size) / 2,
      size,
      size,
      0,
      0,
      256,
      256,
    );
    for (const quality of [0.88, 0.75, 0.6, 0.45]) {
      const result = canvas.toDataURL("image/jpeg", quality);
      if (
        result.startsWith("data:image/jpeg;base64,") &&
        atob(result.split(",")[1]).length <= MAX_AVATAR_BYTES
      )
        return result;
    }
    throw new Error("This image could not be resized. Try a different photo.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
