import { useState } from "react";

interface Props {
  src?: string;
  source: string;
  loadImages?: boolean;
}

function sourceHue(source: string): number {
  let hash = 0;
  for (let i = 0; i < source.length; i++) {
    hash = (hash * 31 + source.charCodeAt(i)) % 360;
  }
  return hash;
}

/**
 * 16:9 article image with reserved space, lazy loading and a deterministic
 * colored placeholder (source initial) when the image is missing or broken.
 */
export function ArticleImage({ src, source, loadImages = true }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initial = (source.trim().charAt(0) || "?").toUpperCase();
  const usable = Boolean(src) && loadImages && failedSrc !== src;
  const hue = sourceHue(source || "?");

  return (
    <span
      className="article-image"
      style={{ backgroundColor: `hsl(${hue} 42% 22%)` }}
      aria-hidden="true"
    >
      {usable ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src ?? null)}
        />
      ) : (
        <span className="article-image-placeholder" style={{ backgroundColor: `hsl(${hue} 42% 22%)` }}>
          {initial}
        </span>
      )}
    </span>
  );
}
