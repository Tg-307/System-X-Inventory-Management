// A scalable isometric warehouse with a different roof, loading bay and yard for each zone.
export function Facility({ zone }: { zone: string }) {
  const annex = zone !== "A";
  const height = zone === "C" ? 12 : 0;
  return (
    <svg
      className="facility"
      viewBox="0 0 180 146"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={"dots" + zone}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r=".85" fill="currentColor" opacity=".26" />
        </pattern>
        <linearGradient id={"roof" + zone} x2="1" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".25" />
        </linearGradient>
      </defs>
      <path fill={`url(#dots${zone})`} d="M9 2h170v126H9z" />
      <g stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round">
        <path
          d="M9 94 84 55l86 44-77 42Z"
          fill="currentColor"
          opacity=".12"
          stroke="none"
        />
        <path
          d="M11 89v5l82 43 76-42v-5"
          fill="currentColor"
          fillOpacity=".34"
        />
        <path d="M11 89 84 50l85 40-76 42Z" fill="var(--pale)" />
        <g transform={`translate(0,${-height})`}>
          <path
            d={`M30 49v${40 + height}l64 33V81Z`}
            fill="currentColor"
            fillOpacity=".85"
          />
          <path
            d={`M94 81v${41 + height}l58-32V49Z`}
            fill="currentColor"
            fillOpacity=".5"
          />
          <path d="M30 49 87 20l65 29-58 32Z" fill="white" />
          <path d="M30 49 87 20l65 29-58 32Z" fill={`url(#roof${zone})`} />
          <path d="M30 49v5l64 32 58-32v-5L94 81Z" fill="white" />
          {Array.from({ length: 7 }, (_, i) => (
            <path
              key={i}
              d={`M${39 + i * 7} ${49 + i * 3.46}l48 -24`}
              opacity=".32"
            />
          ))}
          {annex &&
            [0, 1].map((i) => (
              <g key={i} transform={`translate(${77 + i * 17},${38 + i * 8})`}>
                <path
                  d="M0 0v7l13 6 11-6V0"
                  fill="currentColor"
                  fillOpacity=".7"
                />
                <path d="M0 0l11-6 13 6-11 6Z" fill="white" />
                <path d="M6 0l7 3m-3-5 7 3" />
              </g>
            ))}
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              transform={`translate(${36 + 10 * i},${63 + i * 5})`}
              d="M0 0v7l7 3.5v-7Z"
              fill="var(--pale)"
            />
          ))}
          {[0, 1, 2].map((i) => (
            <g
              key={i}
              transform={`translate(${100 + 16 * i},${97 - i * 8.8 + height}) skewY(-29)`}
            >
              <path fill="white" d="M0 0h12v21H0z" />
              <path d="M1 4h10M1 8h10M1 12h10M1 16h10" opacity=".55" />
              <path fill="currentColor" d="M-1-3h14V0H-1z" />
            </g>
          ))}
          <text
            x="50"
            y={72 + height}
            transform="skewY(27)"
            fill="white"
            stroke="none"
            fontWeight="800"
            fontSize="16"
          >
            {zone}
          </text>
        </g>
        {[0, 1, ...(zone === "B" ? [2] : [])].map((i) => (
          <g key={i} transform={`translate(${19 + i * 14},${91 + i * 7})`}>
            <path
              d="M0 0v11l11 6 10-6V0"
              fill="currentColor"
              fillOpacity=".65"
            />
            <path d="M0 0l10-5 11 5-10 6Z" fill="white" />
            <path d="M11 6v11M5-2l11 5v5" />
          </g>
        ))}
      </g>
    </svg>
  );
}
