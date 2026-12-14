import type { Article } from "@/lib/types";

const beijingDateTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function PublishedTime({
  article,
  full = false,
}: {
  article: Pick<Article, "publishedAt">;
  full?: boolean;
}) {
  const { publishedAt } = article;
  if (!publishedAt || !Number.isFinite(Date.parse(publishedAt))) return <>时间未知</>;

  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(publishedAt);
  const text = dateOnly ? publishedAt : beijingDateTime.format(new Date(publishedAt));
  return (
    <time dateTime={publishedAt} title={`来源发布于 ${text}${dateOnly ? "" : "（北京时间）"}`}>
      {full ? text : text.slice(5)}
    </time>
  );
}
