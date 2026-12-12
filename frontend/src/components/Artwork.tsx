export function theme(category = '') {
  switch (category.trim().toLowerCase()) {
    case 'music':
    case 'concert':
    case 'live music':
      return 'music';
    case 'film':
    case 'cinema':
      return 'cinema';
    case 'theatre':
    case 'theater':
      return 'theatre';
    case 'market':
    case 'community':
      return 'community';
    default:
      return 'other';
  }
}

export function Artwork({ category }: { category?: string }) {
  const kind = theme(category);
  const lines = Array.from({ length: 11 }, (_, i) => i);
  return (
    <svg
      className="art"
      viewBox="0 0 140 110"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      {lines.map((i) => {
        switch (kind) {
          case 'music':
            return (
              <ellipse
                key={i}
                cx="70"
                cy="55"
                rx="62"
                ry="25"
                transform={`rotate(${i * 16} 70 55)`}
              />
            );
          case 'cinema':
            return (
              <rect
                key={i}
                x={6 + i * 6}
                y={10 + i * 3}
                width={128 - i * 12}
                height={90 - i * 6}
                transform={`rotate(${i * 4 - 12} 70 55)`}
              />
            );
          case 'theatre':
            return (
              <path
                key={i}
                d={`M${8 + i * 6} 4 Q${10 + i * 7} 52 6 ${52 + i * 5} M${132 - i * 6} 4 Q${130 - i * 7} 52 134 ${52 + i * 5}`}
              />
            );
          case 'community':
            return (
              <path key={i} d={`M5 ${36 + i * 6} l32 -24 33 24 33 -24 32 24`} />
            );
          default:
            return (
              <path
                key={i}
                d={`M${6 + i * 6} 101 V46 a34 34 0 0 1 68 0 V101`}
              />
            );
        }
      })}
    </svg>
  );
}
