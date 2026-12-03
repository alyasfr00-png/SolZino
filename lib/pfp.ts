import { api } from "@/lib/api-client";

/** Crop to a small jpeg so the photo can be stored and shown to every player. */
export function shrinkPfp(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 96;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Could not read that photo."));
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      let quality = 0.72;
      let url = canvas.toDataURL("image/jpeg", quality);
      while (url.length > 46_000 && quality > 0.4) {
        quality -= 0.08;
        url = canvas.toDataURL("image/jpeg", quality);
      }
      if (url.length > 48_000) reject(new Error("Photo is too large."));
      else resolve(url);
    };
    img.onerror = () => reject(new Error("Could not read that photo."));
    img.src = src;
  });
}

export async function savePfp(pid: string, file: File) {
  const pfp = await shrinkPfp(await blobToData(file));
  localStorage.setItem(`solzino-pfp-${pid}`, pfp);
  await api("/api/pfp", { method: "POST", body: { pfp } });
  window.dispatchEvent(new Event("solzino:pfp"));
  return pfp;
}

function blobToData(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read that photo."));
    reader.readAsDataURL(file);
  });
}
