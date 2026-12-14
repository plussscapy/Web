"use client";

import React, { useEffect, useState } from "react";
import { AVATAR_PRESETS, SITE_CONFIG, type UserAvatarConfig } from "@/lib/site-config";

interface UserAvatarProps {
  name: string;
  avatar: UserAvatarConfig;
  size?: "md" | "lg";
}

export function UserAvatar({ name, avatar, size = "md" }: UserAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [avatar.type, avatar.imageDataUrl]);

  const preset =
    AVATAR_PRESETS.find((p) => p.id === avatar.presetId) ?? AVATAR_PRESETS[0];
  const initial = (name.trim() || SITE_CONFIG.defaultUserName).slice(0, 1);

  const dimClass =
    size === "lg" ? "w-20 h-20 text-[28px]" : "w-12 h-12 text-[18px]";

  if (avatar.type === "image" && avatar.imageDataUrl && !imageFailed) {
    return (
      <div
        className={`${dimClass} rounded-full overflow-hidden shrink-0 border`}
        style={{ borderColor: "var(--border)" }}
      >
        <img
          src={avatar.imageDataUrl}
          alt={`${name} 头像`}
          onError={() => setImageFailed(true)}
          className="w-full h-full object-cover block"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dimClass} rounded-full grid place-items-center font-bold shrink-0 select-none transition-colors duration-300`}
      style={{
        backgroundColor: preset.bg,
        color: preset.fg,
      }}
    >
      {initial}
    </div>
  );
}
