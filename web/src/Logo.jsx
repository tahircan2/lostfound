// A luggage tag with a spark: a found item that gets tagged by AI Vision.
export default function Logo({ size = 32 }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="lf-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a5b4fc" />
          <stop offset=".55" stopColor="#6366f1" />
          <stop offset="1" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#lf-g)" />
      <path
        d="M6.5 16 11.9 10.4c.4-.4.9-.6 1.4-.6H23.5a2 2 0 0 1 2 2v8.4a2 2 0 0 1-2 2H13.3c-.5 0-1-.2-1.4-.6Z"
        fill="rgb(255 255 255 / .18)" stroke="#fff" strokeWidth="2" strokeLinejoin="round"
      />
      <circle cx="12.6" cy="16" r="1.6" fill="#fff" />
      <path d="M19.6 12.7l.95 2.35 2.35.95-2.35.95-.95 2.35-.95-2.35-2.35-.95 2.35-.95Z" fill="#fff" />
    </svg>
  );
}
