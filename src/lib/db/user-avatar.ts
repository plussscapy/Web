import "server-only";
import { AVATAR_PRESETS, type UserAvatarConfig } from "@/lib/site-config";

const jpegPrefix = "data:image/jpeg;base64,";
const maxAvatarBytes = 128 * 1024;
const maxEncodedLength = Math.ceil(maxAvatarBytes / 3) * 4;

function isAvatarJpeg(dataUrl: unknown): dataUrl is string {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith(jpegPrefix) ||
    dataUrl.length > jpegPrefix.length + maxEncodedLength) return false;

  const encoded = dataUrl.slice(jpegPrefix.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;

  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length < 4 || bytes.length > maxAvatarBytes || bytes.toString("base64") !== encoded ||
    bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return false;

  // Bound the decoded image size before returning the avatar to clients.
  let hasFrame = false;
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset++] === 0xff) {
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (!marker || offset + 2 > bytes.length) return false;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length - 2) return false;
    if (marker === 0xda) return hasFrame && length >= 6;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (hasFrame || length < 8) return false;
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      if (width === 0 || height === 0 || width > 512 || height > 512) return false;
      hasFrame = true;
    }
    offset += length;
  }
  return false;
}

export function normalizeUserAvatar(input: unknown): UserAvatarConfig | null {
  if (!input || typeof input !== "object") return null;
  const { type, presetId, imageDataUrl } = input as Partial<UserAvatarConfig>;
  const preset = AVATAR_PRESETS.find((item) => item.id === presetId) ?? AVATAR_PRESETS[0];
  if (type === "preset") return { type, presetId: preset.id };
  if (type === "image" && isAvatarJpeg(imageDataUrl)) return { type, presetId: preset.id, imageDataUrl };
  return null;
}
