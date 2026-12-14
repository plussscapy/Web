import type { Metadata, Viewport } from "next";
import React from "react";
import { AddToHomeScreenPrompt } from "@/components/AddToHomeScreenPrompt";
import { AppProviders } from "@/components/AppProviders";
import { ArticleSheetModal } from "@/components/ArticleSheetModal";
import { BottomNav } from "@/components/BottomNav";
import { SITE_CONFIG } from "@/lib/site-config";
import "./globals.css";

export const metadata: Metadata = {
  title: `${SITE_CONFIG.name} ${SITE_CONFIG.englishName} · 全球市场与财经动态`,
  description: SITE_CONFIG.tagline,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_CONFIG.name,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fb" },
    { media: "(prefers-color-scheme: dark)", color: "#1E1E1E" },
  ],
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('${SITE_CONFIG.storageKeys.theme}');
    var resolved = 'light';
    if (t === 'dark' || t === 'light') {
      resolved = t;
    } else if (t === 'system') {
      resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.dataset.theme = resolved;
    var c = localStorage.getItem('${SITE_CONFIG.storageKeys.marketColor}');
    document.documentElement.dataset.marketColor = (c === 'global' || c === 'cn') ? c : 'cn';
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
    document.documentElement.dataset.marketColor = 'cn';
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans min-h-screen">
        <AppProviders>
          {children}
          <BottomNav />
          <ArticleSheetModal />
          <AddToHomeScreenPrompt />
        </AppProviders>
      </body>
    </html>
  );
}
