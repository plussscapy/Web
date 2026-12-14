import type { Article } from "@/lib/types";

type ArticleOrigin = Pick<Article, "sourceTier" | "publicationType" | "filingType">;

const OFFICIAL_LABELS = { compact: "官方", detail: "官方披露", source: "官方信源" };

export function ArticleSourceBadge({
  article,
  variant = "compact",
  showFilingType = false,
}: {
  article: ArticleOrigin;
  variant?: "compact" | "detail" | "source";
  showFilingType?: boolean;
}) {
  const personal = article.publicationType === "personal";
  const official = !personal && article.sourceTier === "primary";
  if (!official && !personal && variant !== "source") return null;

  const label = personal ? "个人发布" : official ? OFFICIAL_LABELS[variant] : "权威媒体";
  const filingType = official && (variant === "detail" || showFilingType) ? article.filingType : undefined;
  const size = variant === "detail"
    ? "inline-flex items-center px-2 py-0.5 rounded-[5px] text-[11px]"
    : "inline-block max-w-[120px] truncate px-1.5 py-[1px] rounded-[4px] text-[10px] leading-[13px]";

  return (
    <span
      className={`shrink-0 font-semibold ${size}`}
      style={{
        backgroundColor: official ? "var(--brand-soft)" : "var(--subtle)",
        color: official ? "var(--brand)" : "var(--muted)",
      }}
    >
      {label}{filingType ? ` · ${filingType}` : ""}
    </span>
  );
}
