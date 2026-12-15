import s from "./instrument.module.css";

export default function InstrumentLoading() {
  return (
    <main className={`app-shell ${s.shell}`} role="status" aria-busy="true">
      <span className="sr-only">正在加载标的详情</span>
      <div className={`${s.card} ${s.skeleton}`} />
      <div className={`${s.card} ${s.chartSkeleton}`} />
    </main>
  );
}
