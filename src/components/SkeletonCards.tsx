export function SkeletonCards({ count = 7 }: { count?: number }) {
  return (
    <div className="skeleton-grid" aria-label="Loading articles" aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <div className={`article-skeleton ${i === 0 ? "is-lead" : ""}`} key={i}>
          <div className="sk-media" />
          <div className="sk-line w-40" />
          <div className="sk-line w-90" />
          <div className="sk-line w-70" />
        </div>
      ))}
    </div>
  );
}
