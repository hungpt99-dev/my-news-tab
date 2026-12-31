export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="skeleton-cards" aria-label="Loading articles" aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <div className="article-skeleton" key={i}>
          <div className="sk-line w-40" />
          <div className="sk-line w-80" />
          <div className="sk-line w-60" />
        </div>
      ))}
    </div>
  );
}
