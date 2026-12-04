// Keep attachment uploads small enough for quick offline capture and mobile sync.
export async function readTaskImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    let scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    for (;;) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("invalidImage");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
      const encoded = blob?.type === "image/webp" ? blob : new Blob([
        await (await import("@jsquash/webp/encode.js")).default(
          ctx.getImageData(0, 0, canvas.width, canvas.height), { quality: 82 }),
      ], { type: "image/webp" });
      if (encoded.size > 0 && encoded.size <= 90000) {
        const bytes = new Uint8Array(await encoded.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 8192) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
        }
        return btoa(binary);
      }
      scale *= 0.75;
    }
  } finally { bitmap.close(); }
}
