import type { JSX } from 'react';

export function AetherosLogo({ className }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 1024 1024"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        {/* Light background */}
        <linearGradient id="bgGrad" x1="128" y1="128" x2="896" y2="896" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FBFF" />
          <stop offset="55%" stopColor="#EEF4FF" />
          <stop offset="100%" stopColor="#E9EEFF" />
        </linearGradient>

        {/* Stroke gradient */}
        <linearGradient id="neonStroke" x1="320" y1="740" x2="760" y2="280" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1992FF" />
          <stop offset="52%" stopColor="#5A6BFF" />
          <stop offset="100%" stopColor="#8A4DFF" />
        </linearGradient>

        {/* Orbit gradient */}
        <linearGradient id="orbitStroke" x1="270" y1="620" x2="780" y2="400" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34B6FF" />
          <stop offset="100%" stopColor="#8A4DFF" />
        </linearGradient>

        {/* Soft controlled glow for light UI */}
        <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feColorMatrix
            in="blur"
            type="matrix"
            values="1 0 0 0 0
                    0 1 0 0 0
                    0 0 1 0 0
                    0 0 0 0.28 0"
            result="glow"
          />
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Subtle shadow */}
        <filter id="panelShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="14" stdDeviation="28" floodColor="#6E7CA0" floodOpacity="0.14" />
        </filter>

        {/* Tiny node glow */}
        <filter id="nodeGlow" x="-150%" y="-150%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Rounded icon tile */}
      <rect x="96" y="96" width="832" height="832" rx="220" fill="url(#bgGrad)" filter="url(#panelShadow)" />

      {/* subtle inner border */}
      <rect x="96.5" y="96.5" width="831" height="831" rx="219.5" stroke="#FFFFFF" strokeOpacity="0.9" />
      <rect x="112.5" y="112.5" width="799" height="799" rx="203.5" stroke="#C9D7F5" strokeOpacity="0.55" />

      {/* ambient halo */}
      <circle cx="512" cy="500" r="210" fill="url(#neonStroke)" opacity="0.05" />
      <circle cx="512" cy="500" r="150" fill="url(#neonStroke)" opacity="0.035" />

      {/* orbit behind */}
      <g filter="url(#softGlow)">
        <path
          d="M304 622C347 697 425 748 514 748C651 748 762 637 762 500C762 462 754 427 739 394"
          stroke="url(#orbitStroke)"
          strokeWidth="14"
          strokeLinecap="round"
          opacity="0.22"
        />
      </g>

      {/* glow layer */}
      <g filter="url(#softGlow)">
        <path
          d="M350 706L502 328"
          stroke="url(#neonStroke)"
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M674 706L522 328"
          stroke="url(#neonStroke)"
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M428 558H490" stroke="url(#neonStroke)" strokeWidth="16" strokeLinecap="round" />
        <path d="M534 558H596" stroke="url(#neonStroke)" strokeWidth="16" strokeLinecap="round" />
      </g>

      {/* crisp dark edge underlay for light backgrounds */}
      <g opacity="0.22">
        <path d="M350 706L502 328" stroke="#16335B" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M674 706L522 328" stroke="#16335B" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M428 558H490" stroke="#16335B" strokeWidth="12" strokeLinecap="round" />
        <path d="M534 558H596" stroke="#16335B" strokeWidth="12" strokeLinecap="round" />
      </g>

      {/* main A */}
      <g>
        <path
          d="M350 706L502 328"
          stroke="url(#neonStroke)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M674 706L522 328"
          stroke="url(#neonStroke)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M428 558H490" stroke="url(#neonStroke)" strokeWidth="10" strokeLinecap="round" />
        <path d="M534 558H596" stroke="url(#neonStroke)" strokeWidth="10" strokeLinecap="round" />

        {/* circuit accents */}
        <path d="M478 388H512" stroke="url(#neonStroke)" strokeWidth="5" strokeLinecap="round" opacity="0.9" />
        <path d="M468 658H498" stroke="url(#neonStroke)" strokeWidth="5" strokeLinecap="round" opacity="0.75" />
        <path d="M526 658H556" stroke="url(#neonStroke)" strokeWidth="5" strokeLinecap="round" opacity="0.75" />
      </g>

      {/* orbit front */}
      <g filter="url(#softGlow)">
        <path
          d="M739 394C701 320 625 270 538 270C401 270 290 381 290 518C290 553 297 588 311 620"
          stroke="url(#orbitStroke)"
          strokeWidth="13"
          strokeLinecap="round"
          opacity="0.88"
        />
      </g>

      {/* orbit node */}
      <g filter="url(#nodeGlow)">
        <circle cx="739" cy="394" r="10" fill="#8A4DFF" />
        <circle cx="739" cy="394" r="4.5" fill="#FFFFFF" fillOpacity="0.95" />
      </g>

      {/* anchor nodes */}
      <g filter="url(#nodeGlow)">
        <circle cx="502" cy="328" r="6.5" fill="#DDF4FF" />
        <circle cx="522" cy="328" r="6.5" fill="#E8DEFF" />
        <circle cx="350" cy="706" r="6" fill="#7FD3FF" />
        <circle cx="674" cy="706" r="6" fill="#A48BFF" />
        <circle cx="428" cy="558" r="5.5" fill="#7FD3FF" />
        <circle cx="596" cy="558" r="5.5" fill="#A48BFF" />
      </g>

      {/* subtle top highlight */}
      <ellipse cx="512" cy="230" rx="210" ry="62" fill="#FFFFFF" opacity="0.45" />
    </svg>
  );
}

export function AetherosWordmark({ className }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 1400 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        {/* Gradient */}
        <linearGradient id="brandGrad" x1="0" y1="0" x2="1400" y2="400" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1992FF" />
          <stop offset="50%" stopColor="#5A6BFF" />
          <stop offset="100%" stopColor="#8A4DFF" />
        </linearGradient>

        {/* Subtle glow */}
        <filter id="softGlow2" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ICON GROUP */}
      <g transform="translate(40,40) scale(0.6)">
        {/* A symbol */}
        <g filter="url(#softGlow2)">
          <path
            d="M350 706L502 328"
            stroke="url(#brandGrad)"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M674 706L522 328"
            stroke="url(#brandGrad)"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path d="M428 558H490" stroke="url(#brandGrad)" strokeWidth="14" strokeLinecap="round" />
          <path d="M534 558H596" stroke="url(#brandGrad)" strokeWidth="14" strokeLinecap="round" />
        </g>

        {/* orbit */}
        <path
          d="M739 394C701 320 625 270 538 270C401 270 290 381 290 518"
          stroke="url(#brandGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          opacity="0.8"
        />

        {/* orbit dot */}
        <circle cx="739" cy="394" r="8" fill="#8A4DFF" />
      </g>

      {/* WORDMARK */}
      <g transform="translate(420,230)">
        <text
          x="0"
          y="0"
          fontFamily="Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
          fontSize="120"
          fontWeight="600"
          letterSpacing="2"
          fill="currentColor"
        >
          Aetheros
        </text>
      </g>

      {/* subtle accent underline */}
      <rect x="420" y="250" width="420" height="4" rx="2" fill="url(#brandGrad)" opacity="0.6" />
    </svg>
  );
}
