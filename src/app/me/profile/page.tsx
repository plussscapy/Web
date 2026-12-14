"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppState } from "@/components/AppProviders";
import { FloatingMastheadShell } from "@/components/FloatingMastheadShell";
import { setMeFlashToast } from "@/components/auth/types";
import { UserAvatar } from "@/components/UserAvatar";
import { AVATAR_PRESETS, SITE_CONFIG, type UserAvatarConfig } from "@/lib/site-config";

const AVATAR_OUTPUT_SIZE = 256;
const MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB
const MAX_AVATAR_JPEG_BYTES = 128 * 1024; // 128 KiB
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const JPEG_DATA_URL_PREFIX = "data:image/jpeg;base64,";
const JPEG_QUALITIES = [0.86, 0.78, 0.68, 0.58, 0.48, 0.38, 0.28];

interface ProcessedAvatarResult {
  dataUrl: string;
  byteLength: number;
  width: number;
  height: number;
}

class AvatarAbortError extends Error {
  constructor() {
    super("已取消图片处理");
    this.name = "AvatarAbortError";
  }
}

function validateJpegDataUrl(dataUrl: string): { valid: boolean; byteLength: number } {
  if (!dataUrl.startsWith(JPEG_DATA_URL_PREFIX)) {
    return { valid: false, byteLength: 0 };
  }
  const base64 = dataUrl.slice(JPEG_DATA_URL_PREFIX.length);
  if (!base64 || base64.length < 8) {
    return { valid: false, byteLength: 0 };
  }
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const byteLength = Math.floor((base64.length * 3) / 4) - padding;
  if (byteLength <= 3) {
    return { valid: false, byteLength: 0 };
  }
  try {
    const head = atob(base64.slice(0, 8));
    // Verify JPEG Start-Of-Image (SOI) marker: 0xFF 0xD8 0xFF
    if (
      head.length < 3 ||
      head.charCodeAt(0) !== 0xff ||
      head.charCodeAt(1) !== 0xd8 ||
      head.charCodeAt(2) !== 0xff
    ) {
      return { valid: false, byteLength: 0 };
    }
  } catch {
    return { valid: false, byteLength: 0 };
  }
  return { valid: true, byteLength };
}

function isSupportedSourceImage(file: File): boolean {
  const mime = file.type.trim().toLowerCase();
  if (mime) {
    return ALLOWED_MIME_TYPES.has(mime);
  }
  return ALLOWED_EXTENSIONS.test(file.name);
}

function formatKilobytes(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

function cropAndResizeImage(
  file: File,
  signal?: AbortSignal
): Promise<ProcessedAvatarResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AvatarAbortError());
      return;
    }

    if (!isSupportedSourceImage(file)) {
      reject(new Error("仅支持 JPG、PNG、WebP 格式的图片"));
      return;
    }
    if (file.size <= 0) {
      reject(new Error("所选图片文件为空，请重新选择"));
      return;
    }
    if (file.size > MAX_SOURCE_FILE_BYTES) {
      reject(new Error("原图大小超过 10 MB 上限，请更换较小的图片"));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    let settled = false;
    let revoked = false;

    const cleanup = () => {
      if (!revoked) {
        revoked = true;
        URL.revokeObjectURL(objectUrl);
      }
      img.onload = null;
      img.onerror = null;
      img.src = "";
      signal?.removeEventListener("abort", onAbort);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onAbort = () => {
      fail(new AvatarAbortError());
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    img.onerror = () => {
      fail(new Error("图片读取失败，文件可能已损坏或格式不受支持"));
    };

    img.onload = () => {
      if (settled || signal?.aborted) {
        fail(new AvatarAbortError());
        return;
      }

      const sw = img.naturalWidth || img.width;
      const sh = img.naturalHeight || img.height;
      if (sw <= 0 || sh <= 0) {
        fail(new Error("无法识别图片尺寸，请更换其他图片"));
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_OUTPUT_SIZE;
      canvas.height = AVATAR_OUTPUT_SIZE;

      try {
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          fail(new Error("浏览器画布不可用，请刷新页面后重试"));
          return;
        }

        // Fill white backdrop so transparent PNG/WebP images export cleanly to JPEG.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        const minSide = Math.min(sw, sh);
        const sx = (sw - minSide) / 2;
        const sy = (sh - minSide) / 2;
        ctx.drawImage(
          img,
          sx,
          sy,
          minSide,
          minSide,
          0,
          0,
          AVATAR_OUTPUT_SIZE,
          AVATAR_OUTPUT_SIZE
        );

        let encodedAnyJpeg = false;
        let selectedDataUrl: string | null = null;
        let selectedBytes = 0;

        for (const quality of JPEG_QUALITIES) {
          const candidate = canvas.toDataURL("image/jpeg", quality);
          const parsed = validateJpegDataUrl(candidate);
          if (!parsed.valid) {
            continue;
          }
          encodedAnyJpeg = true;
          if (parsed.byteLength <= MAX_AVATAR_JPEG_BYTES) {
            selectedDataUrl = candidate;
            selectedBytes = parsed.byteLength;
            break;
          }
        }

        if (!selectedDataUrl) {
          fail(
            new Error(
              encodedAnyJpeg
                ? "裁切压缩后的头像仍超过 128 KB 上限，请更换其他图片"
                : "当前浏览器无法生成 JPEG 头像，请更换浏览器重试"
            )
          );
          return;
        }

        if (signal?.aborted) {
          fail(new AvatarAbortError());
          return;
        }

        settled = true;
        cleanup();
        resolve({
          dataUrl: selectedDataUrl,
          byteLength: selectedBytes,
          width: AVATAR_OUTPUT_SIZE,
          height: AVATAR_OUTPUT_SIZE,
        });
      } catch {
        fail(new Error("图片裁切处理失败，请更换其他图片重试"));
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    };

    img.src = objectUrl;
  });
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent anim-spin"
    />
  );
}

export default function EditProfilePage() {
  const router = useRouter();
  const { userName, userAvatar, account, authRevision, saveProfile } = useAppState();

  const [draftName, setDraftName] = useState(userName);
  const [draftAvatar, setDraftAvatar] = useState<UserAvatarConfig>(userAvatar);
  const [processingImage, setProcessingImage] = useState(false);
  const [previewMeta, setPreviewMeta] = useState<{
    byteLength: number;
    width: number;
    height: number;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameDirtyRef = useRef(false);
  const avatarDirtyRef = useRef(false);
  const lastAuthRevisionRef = useRef(authRevision);
  const processSeqRef = useRef(0);
  const processAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const savingRef = useRef(false);

  const cancelInFlightImage = () => {
    processSeqRef.current += 1;
    processAbortRef.current?.abort();
    processAbortRef.current = null;
    setProcessingImage(false);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      processSeqRef.current += 1;
      processAbortRef.current?.abort();
      processAbortRef.current = null;
    };
  }, []);

  // Reset form draft when active account/guest identity switches.
  useEffect(() => {
    if (lastAuthRevisionRef.current !== authRevision) {
      lastAuthRevisionRef.current = authRevision;
      cancelInFlightImage();
      nameDirtyRef.current = false;
      avatarDirtyRef.current = false;
      setDraftName(userName);
      setDraftAvatar(userAvatar);
      setPreviewMeta(null);
      setUploadError(null);
      setSaveError(null);
    }
  }, [authRevision, userName, userAvatar]);

  // Sync hydrated/cloud values only if user hasn't started editing that field locally.
  useEffect(() => {
    if (!nameDirtyRef.current) {
      setDraftName(userName);
    }
  }, [userName]);

  useEffect(() => {
    if (!avatarDirtyRef.current) {
      setDraftAvatar(userAvatar);
      setPreviewMeta(null);
    }
  }, [userAvatar]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset value immediately so selecting the exact same file again still triggers onChange.
    e.target.value = "";
    if (!file || savingRef.current) return;

    processAbortRef.current?.abort();
    const controller = new AbortController();
    processAbortRef.current = controller;
    const seq = ++processSeqRef.current;

    setUploadError(null);
    setSaveError(null);
    setProcessingImage(true);

    try {
      const result = await cropAndResizeImage(file, controller.signal);
      if (!mountedRef.current || seq !== processSeqRef.current) return;
      avatarDirtyRef.current = true;
      setDraftAvatar((prev) => ({
        type: "image",
        presetId: prev.presetId || "cobalt",
        imageDataUrl: result.dataUrl,
      }));
      setPreviewMeta({
        byteLength: result.byteLength,
        width: result.width,
        height: result.height,
      });
    } catch (error) {
      if (!mountedRef.current || seq !== processSeqRef.current) return;
      if (error instanceof AvatarAbortError) return;
      setUploadError(
        error instanceof Error && error.message
          ? error.message
          : "图片处理失败，请更换一张重试"
      );
    } finally {
      if (mountedRef.current && seq === processSeqRef.current) {
        if (processAbortRef.current === controller) {
          processAbortRef.current = null;
        }
        setProcessingImage(false);
      }
    }
  };

  const handleSelectPreset = (presetId: string) => {
    if (savingRef.current) return;
    cancelInFlightImage();
    avatarDirtyRef.current = true;
    setUploadError(null);
    setSaveError(null);
    setPreviewMeta(null);
    setDraftAvatar({ type: "preset", presetId });
  };

  const handleResetToPreset = () => {
    if (savingRef.current) return;
    cancelInFlightImage();
    avatarDirtyRef.current = true;
    setUploadError(null);
    setSaveError(null);
    setPreviewMeta(null);
    setDraftAvatar((prev) => ({
      type: "preset",
      presetId: prev.presetId || "cobalt",
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current || processingImage) return;

    savingRef.current = true;
    setSaving(true);
    setSaveError(null);

    try {
      const result = await saveProfile({
        userName: draftName,
        userAvatar: draftAvatar,
      });

      if (!mountedRef.current) return;

      if (!result.ok) {
        setSaveError(result.error);
        return;
      }

      nameDirtyRef.current = false;
      avatarDirtyRef.current = false;
      setPreviewMeta(null);
      setMeFlashToast(
        result.mode === "cloud"
          ? "资料已保存并同步到云端"
          : account
            ? "资料已保存"
            : "资料已保存到本机"
      );
      router.push("/me");
    } finally {
      savingRef.current = false;
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  };

  const previewHint = processingImage
    ? "正在居中裁切并压缩为 256×256 JPEG…"
    : draftAvatar.type === "image"
      ? previewMeta
        ? `已居中裁切预览 · ${previewMeta.width}×${previewMeta.height} JPEG · ${formatKilobytes(previewMeta.byteLength)}（点击保存生效）`
        : "当前使用自定义头像（256×256 JPEG）"
      : "支持 JPG、PNG、WebP，原图不超过 10 MB，自动居中裁切为 256×256";

  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      {/* Unified Floating Subpage Masthead */}
      <FloatingMastheadShell
        shellClassName="[--masthead-shell-max-width:720px]"
        frameClassName="grid grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center gap-2"
      >
        <button
          type="button"
          disabled={saving}
          onClick={() => router.back()}
          aria-label="返回我的页面"
          className="justify-self-start w-11 h-11 rounded-full grid place-items-center cursor-pointer floating-masthead-btn disabled:opacity-50"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        <span
          className="floating-masthead-title text-[16px] font-bold tracking-[-0.015em] truncate"
          style={{ color: "var(--text)" }}
        >
          编辑资料
        </span>

        <button
          type="submit"
          form="edit-profile-form"
          disabled={saving || processingImage}
          className="justify-self-end h-10 sm:h-11 px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer floating-masthead-primary-btn disabled:opacity-55"
        >
          {saving && <Spinner />}
          <span>{saving ? "保存中…" : "保存"}</span>
        </button>
      </FloatingMastheadShell>

      <main className="app-shell pt-4 pb-12 max-w-[720px]">
        <form
          id="edit-profile-form"
          onSubmit={(e) => void handleSave(e)}
          className="flex flex-col gap-[24px]"
        >
          {saveError && (
            <div
              role="alert"
              className="anim-fade-soft px-4 py-3 rounded-[14px] border text-[13px] leading-[20px]"
              style={{
                backgroundColor: "var(--danger-bg)",
                borderColor: "var(--danger-border)",
                color: "var(--danger)",
              }}
            >
              {saveError}
            </div>
          )}

          {/* Avatar Preview & Upload Section */}
          <section
            aria-label="编辑头像"
            className="anim-rise rounded-[14px] border p-5 flex flex-col items-center gap-4"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="relative">
              <UserAvatar name={draftName} avatar={draftAvatar} size="lg" />
              {processingImage && (
                <div
                  role="status"
                  aria-label="正在处理头像图片"
                  className="absolute inset-0 rounded-full grid place-items-center bg-black/45 text-white backdrop-blur-[1px]"
                >
                  <Spinner />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleFileChange(e)}
                disabled={saving}
                aria-label="选择本地头像图片"
                className="hidden"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95 disabled:opacity-55"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
              >
                {processingImage && <Spinner />}
                <span>
                  {processingImage
                    ? "处理中…"
                    : draftAvatar.type === "image"
                      ? "更换图片"
                      : "上传本地头像"}
                </span>
              </button>
              {draftAvatar.type === "image" && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleResetToPreset}
                  className="h-9 px-3.5 rounded-full text-[13px] font-medium cursor-pointer transition-transform active:scale-95 disabled:opacity-55"
                  style={{
                    backgroundColor: "var(--subtle)",
                    color: "var(--text-2)",
                  }}
                >
                  用首字头像
                </button>
              )}
            </div>

            <p
              role="status"
              aria-live="polite"
              className="m-0 text-[12px] leading-[18px] text-center max-w-[360px]"
              style={{ color: "var(--muted)" }}
            >
              {previewHint}
            </p>

            {uploadError && (
              <div
                role="alert"
                className="w-full px-3.5 py-2.5 rounded-[12px] border text-[12.5px] leading-[19px] text-center"
                style={{
                  backgroundColor: "var(--danger-bg)",
                  borderColor: "var(--danger-border)",
                  color: "var(--danger)",
                }}
              >
                {uploadError}
              </div>
            )}

            {/* Preset Color Swatches */}
            <div className="w-full pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <div
                className="text-[12px] font-medium mb-2.5 text-center"
                style={{ color: "var(--muted)" }}
              >
                或选择首字头像配色
              </div>
              <div className="flex items-center justify-center gap-3 flex-wrap">
                {AVATAR_PRESETS.map((preset) => {
                  const isSelected =
                    draftAvatar.type === "preset" && draftAvatar.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={saving}
                      aria-label={`选择${preset.label}头像`}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectPreset(preset.id)}
                      className="w-10 h-10 rounded-full grid place-items-center text-[14px] font-bold cursor-pointer transition-transform duration-200 active:scale-90 disabled:opacity-55"
                      style={{
                        backgroundColor: preset.bg,
                        color: preset.fg,
                        boxShadow: isSelected
                          ? `0 0 0 2px var(--surface), 0 0 0 4px ${preset.fg}`
                          : "none",
                      }}
                    >
                      {(draftName.trim() || SITE_CONFIG.defaultUserName).slice(0, 1)}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Display Name Input Section */}
          <section
            aria-label="编辑称呼"
            className="anim-rise rounded-[14px] border p-4"
            style={{
              animationDelay: "60ms",
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <label
              htmlFor="profile-name-input"
              className="block text-[13px] font-semibold mb-2"
              style={{ color: "var(--text-2)" }}
            >
              称呼
            </label>
            <input
              id="profile-name-input"
              type="text"
              maxLength={24}
              disabled={saving}
              value={draftName}
              onChange={(e) => {
                nameDirtyRef.current = true;
                setSaveError(null);
                setDraftName(e.target.value);
              }}
              placeholder="输入你的称呼"
              className="w-full h-11 px-3.5 rounded-[12px] border-0 outline-none focus-visible:outline-none text-[16px] disabled:opacity-60"
              style={{
                backgroundColor: "var(--subtle)",
                color: "var(--text)",
                caretColor: "var(--brand)",
              }}
            />
            <p className="m-0 mt-2 text-[12px]" style={{ color: "var(--muted)" }}>
              将同步显示在首页时段问候与「我的」个人名片中。
            </p>
          </section>
        </form>
      </main>
    </div>
  );
}
