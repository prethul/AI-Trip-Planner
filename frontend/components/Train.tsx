export default function Train({ paused }: { paused: boolean }) {
  return (
    <div className="railway" aria-hidden="true">
      <svg
        viewBox="0 0 536 60"
        style={{ animationPlayState: paused ? "paused" : "running" }}
      >
        <defs>
          <linearGradient id="carriage" x2="0" y2="1">
            <stop stopColor="#62d6a6" />
            <stop offset=".23" stopColor="#11845d" />
            <stop offset="1" stopColor="#00503e" />
          </linearGradient>
          <linearGradient id="roof" x2="0" y2="1">
            <stop stopColor="#fffef4" />
            <stop offset="1" stopColor="#9bada5" />
          </linearGradient>
          <linearGradient id="lamp">
            <stop stopColor="#fffac1" stopOpacity=".9" />
            <stop offset="1" stopColor="#ffdc81" stopOpacity="0" />
          </linearGradient>
          <g id="axles">
            <rect width="26" height="7" fill="#182826" rx="3" />
            {[6, 20].map((x) => (
              <circle
                key={x}
                cx={x}
                cy="6"
                r="4.5"
                fill="#162521"
                stroke="#9ea49c"
                strokeWidth="2"
              />
            ))}
          </g>
          <g id="coach">
            <path fill="#152622" d="M1 38h134v7H1zM40 44h49v7H40z" />
            <use href="#axles" x="10" y="44" />
            <use href="#axles" x="93" y="44" />
            <rect
              x="2"
              y="10"
              width="126"
              height="34"
              rx="3"
              fill="url(#carriage)"
            />
            <path fill="url(#roof)" d="M2 13Q2 5 10 5h110q8 0 8 8Z" />
            <path fill="#fff2cc" d="M2 16h126v18H2zM2 39h126v2H2z" />
            <path fill="#e44636" d="M2 31h126v6H2z" />
            {[8, 112].map((x) => (
              <g key={x}>
                <rect
                  x={x}
                  y="14"
                  width="10"
                  height="29"
                  fill="#086049"
                  stroke="#99d7b1"
                />
                <rect
                  x={x + 2}
                  y="17"
                  width="6"
                  height="11"
                  fill="#ffdc8d"
                  rx="1"
                />
              </g>
            ))}
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i} transform={`translate(${22 + i * 11} 18)`}>
                <rect width="9" height="11" rx="1.5" fill="#192f32" />
                <rect
                  x="1"
                  y="1"
                  width="7"
                  height="8"
                  rx="1"
                  fill={i % 3 === 0 ? "#96bfbc" : "#ffdb89"}
                />
                <path d="M1 3h7" stroke="#456563" />
              </g>
            ))}
            <path fill="#ff5952" d="M0 30h3v5H0z" />
          </g>
        </defs>
        <use href="#coach" />
        <use href="#coach" x="132" />
        <use href="#coach" x="264" />
        <g transform="translate(396)">
          <use href="#axles" x="6" y="44" />
          <use href="#axles" x="66" y="44" />
          <path
            fill="#192e2c"
            d="M0 37h103v10H0zM33 45h31v8H33zM16 7h35v9H16z"
          />
          <path fill="url(#carriage)" d="M2 14h58V5h30l6 17 8 3v17H2z" />
          <path fill="url(#roof)" d="M56 7 60 2h31l4 5zM2 11h56v4H2z" />
          <path fill="#fcf2cf" d="M2 27h66l18 6 18-6v10H2z" />
          <path fill="#e34832" d="M2 32h65l19 5 18-5v10H2z" />
          <path
            fill="#162e36"
            stroke="#a0ddd3"
            d="M64 10h11v12H64zM79 10h10l4 12H79z"
          />
          <path d="M8 18h45M8 21h45M8 24h45" stroke="#103d34" strokeWidth="2" />
          <path fill="#eead45" d="M94 43h9l5 10H93z" />
          <path fill="url(#lamp)" d="m103 24 37-10v26l-37-11z" />
          <circle cx="103" cy="27" r="3.2" fill="#fffbd0" />
        </g>
      </svg>
    </div>
  );
}
