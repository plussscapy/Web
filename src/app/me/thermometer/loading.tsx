export default function ThermometerLoading() {
  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      <div className="app-shell max-w-[760px] pt-4 pb-10 space-y-4">
        <div className="flex items-center justify-between h-12">
          <div className="w-11 h-11 rounded-full skeleton-shimmer" />
          <div className="w-24 h-5 rounded-md skeleton-shimmer" />
          <div className="w-11 h-11 rounded-full skeleton-shimmer" />
        </div>
        <div className="h-[360px] rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="h-5 w-36 rounded-md skeleton-shimmer" />
          <div className="mx-auto h-[180px] max-w-[360px] rounded-t-full skeleton-shimmer" />
          <div className="h-11 w-full rounded-[14px] skeleton-shimmer" />
        </div>
        <div className="h-[310px] rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="h-5 w-40 rounded-md skeleton-shimmer" />
          <div className="h-[200px] w-full rounded-[14px] skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
}
