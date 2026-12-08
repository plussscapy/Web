"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppState } from "@/components/AppProviders";
import { UserAvatar } from "@/components/UserAvatar";
import { AVATAR_PRESETS, type UserAvatarConfig } from "@/lib/site-config";

function cropAndResizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("解析图片失败"));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("无法初始化画布"));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function EditProfilePage() {
  const router = useRouter();
  const { userName, setUserName, userAvatar, setUserAvatar } = useAppState();
  const [draftName, setDraftName] = useState(userName);
  const [draftAvatar, setDraftAvatar] = useState<UserAvatarConfig>(userAvatar);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(userName);
  }, [userName]);

  useEffect(() => {
    setDraftAvatar(userAvatar);
  }, [userAvatar]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith("image/")) {
      setUploadError("请选择图片文件");
      return;
    }
    try {
      const dataUrl = await cropAndResizeImage(file);
      setDraftAvatar({
        type: "image",
        presetId: draftAvatar.presetId,
        imageDataUrl: dataUrl,
      });
    } catch {
      setUploadError("图片处理失败，请更换一张重试");
    } finally {
      e.target.value = "";
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setUserName(draftName);
    setUserAvatar(draftAvatar);
    router.push("/me");
  };

  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      {/* Clean Sticky Subpage Topbar */}
      <header className="sticky top-0 z-20" style={{ backgroundColor: "var(--bg)" }}>
        <div className="app-shell h-12 lg:h-14 max-w-[720px] flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="返回我的页面"
            className="h-11 px-2 -ml-2 rounded-full inline-flex items-center gap-1 text-[14px] font-medium cursor-pointer active:scale-95 transition-transform"
            style={{ color: "var(--text-2)" }}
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
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span>返回</span>
          </button>

          <span className="text-[15.5px] font-bold" style={{ color: "var(--text)" }}>
            编辑资料
          </span>

          <button
            type="submit"
            form="edit-profile-form"
            className="h-9 px-4 rounded-full text-[13.5px] font-semibold cursor-pointer active:scale-95 transition-transform"
            style={{
              backgroundColor: "var(--chip-active-bg)",
              color: "var(--chip-active-fg)",
            }}
          >
            保存
          </button>
        </div>
      </header>

      <main className="app-shell pt-4 pb-12 max-w-[720px]">
        <form id="edit-profile-form" onSubmit={handleSave} className="flex flex-col gap-[24px]">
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
            <UserAvatar name={draftName} avatar={draftAvatar} size="lg" />

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-4 rounded-full text-[13px] font-semibold cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
              >
                上传本地头像
              </button>
              {draftAvatar.type === "image" && (
                <button
                  type="button"
                  onClick={() =>
                    setDraftAvatar({
                      type: "preset",
                      presetId: draftAvatar.presetId || "cobalt",
                    })
                  }
                  className="h-9 px-3.5 rounded-full text-[13px] font-medium cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: "var(--subtle)",
                    color: "var(--text-2)",
                  }}
                >
                  用首字头像
                </button>
              )}
            </div>

            {uploadError && (
              <p className="m-0 text-[12px]" style={{ color: "#DC2626" }}>
                {uploadError}
              </p>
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
                      aria-label={`选择${preset.label}头像`}
                      aria-pressed={isSelected}
                      onClick={() =>
                        setDraftAvatar({ type: "preset", presetId: preset.id })
                      }
                      className="w-10 h-10 rounded-full grid place-items-center text-[14px] font-bold cursor-pointer transition-transform duration-200 active:scale-90"
                      style={{
                        backgroundColor: preset.bg,
                        color: preset.fg,
                        boxShadow: isSelected
                          ? `0 0 0 2px var(--surface), 0 0 0 4px ${preset.fg}`
                          : "none",
                      }}
                    >
                      {(draftName.trim() || "读").slice(0, 1)}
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
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="输入你的称呼"
              className="w-full h-11 px-3.5 rounded-[12px] border-0 outline-none focus-visible:outline-none text-[16px]"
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
