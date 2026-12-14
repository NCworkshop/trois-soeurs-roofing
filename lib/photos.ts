import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTOS = 12;

export function uploadDirectory(): string {
  return process.env.UPLOAD_DIR?.trim() || "./uploads";
}

export function sniffImage(bytes: Buffer): "jpg" | "png" | "webp" | "gif" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(png)) {
    return "png";
  }

  if (bytes.length >= 6) {
    const head = bytes.subarray(0, 6).toString("ascii");

    if (head === "GIF87a" || head === "GIF89a") {
      return "gif";
    }
  }

  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

export function contentTypeFor(filename: string): string {
  const extension = path.extname(filename).toLowerCase();

  if (extension === ".png") return "image/png";
  if (extension === ".webp") return "image/webp";
  if (extension === ".gif") return "image/gif";
  return "image/jpeg";
}

export async function saveUploadedPhoto(bytes: Buffer): Promise<string> {
  if (bytes.length > MAX_BYTES) {
    throw new Error("photoSize");
  }

  const kind = sniffImage(bytes);

  if (!kind) {
    throw new Error("photoType");
  }

  const directory = uploadDirectory();
  await fs.mkdir(directory, { recursive: true });
  const filename = `${randomUUID()}.${kind === "jpg" ? "jpg" : kind}`;
  await fs.writeFile(path.join(directory, filename), bytes);
  return `local/${filename}`;
}

export function storedPhotoPath(url: string): string | null {
  if (!url.startsWith("local/")) {
    return null;
  }

  const filename = url.slice("local/".length);

  if (!filename || filename !== path.basename(filename) || filename.includes("..")) {
    return null;
  }

  return path.join(uploadDirectory(), filename);
}
