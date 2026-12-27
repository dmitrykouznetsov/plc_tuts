export function RelayDiagram({
  pressed,
  closed,
}: {
  pressed: boolean;
  closed: boolean;
}) {
  const steel = "#53657b",
    light = "#d8e0ea",
    live = "var(--blue)",
    off = "#95a4b5";
  const command = pressed ? live : off,
    load = closed ? live : off;
  return (
    <svg
      viewBox="0 0 540 370"
      role="img"
      aria-label={`S1 ${pressed ? "нажата" : "отпущена"}, контакт K1 ${closed ? "замкнут" : "разомкнут"}, H1 ${closed ? "горит" : "погашена"}`}
      style={{ width: "100%", padding: 10 }}
    >
      <defs>
        <pattern
          id="relay-dots"
          width="18"
          height="18"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="9" cy="9" r=".9" fill="#c8d2df" />
        </pattern>
        <radialGradient id="lamp-light">
          <stop stopColor="#ffce58" stopOpacity=".65" />
          <stop offset="1" stopColor="#ffce58" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="540" height="370" fill="url(#relay-dots)" />
      <g
        fill="none"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
        stroke={steel}
      >
        <path d="M29 111H75M29 276H337" stroke={live} />
        <path d="M133 111H196M298 111H335" stroke={command} />
        <path d="M419 111H511M417 276H452M498 276H511" stroke={off} />
        <path d="M417 276H452" stroke={load} />
        {/* S1: the button stem is mechanically coupled to the bridge. */}
        <g transform={`translate(0 ${pressed ? 19 : 0})`}>
          <rect
            x="81"
            y="46"
            width="46"
            height="21"
            rx="8"
            fill={pressed ? live : "#95a9be"}
          />
          <path
            d="M104 67V92M72 92H136"
            stroke={pressed ? live : steel}
            strokeWidth="5"
          />
        </g>
        <path d="M70 76H138" strokeWidth="6" />
        {[75, 133].map((x) => (
          <circle key={x} cx={x} cy="111" r="5" fill="#fff" />
        ))}
        <rect x="196" y="49" width="102" height="124" rx="8" fill={light} />
        <rect x="205" y="62" width="84" height="78" rx="4" fill="#354961" />
        <path d="M215 158h64" stroke="#8292a5" strokeDasharray="4 7" />
        {[217, 277].map((x) => (
          <circle
            key={x}
            cx={x}
            cy="111"
            r="6"
            fill={pressed ? "#86e9bd" : "#8292a5"}
            stroke="none"
          />
        ))}
        <rect
          x="335"
          y="86"
          width="84"
          height="50"
          rx="4"
          fill={pressed ? "#d6e6ff" : light}
        />
        <path
          d="M347 124v-13a6 9 0 0 1 12 0 6 9 0 0 1 12 0 6 9 0 0 1 12 0 6 9 0 0 1 12 0 6 9 0 0 1 12 0v13"
          stroke={pressed ? "#205bc5" : steel}
        />
        <path
          d={`M377 136V${closed ? 276 : 259}`}
          strokeDasharray="5 7"
          strokeWidth="2"
        />
        <path
          d={`M337 276L417 ${closed ? 276 : 242}`}
          stroke={closed ? live : steel}
          strokeWidth="5"
        />
        {[337, 417].map((x) => (
          <circle key={x} cx={x} cy="276" r="5" fill="#fff" />
        ))}
        {closed && (
          <>
            <circle
              cx="475"
              cy="276"
              r="62"
              fill="url(#lamp-light)"
              stroke="none"
            />
            <path
              d="M475 238v-9m-26 20-7-7m59 7 7-7m-33 72v9m-26-20-7 7m59-7 7 7"
              stroke="#d69826"
            />
          </>
        )}
        <circle
          cx="475"
          cy="276"
          r="23"
          fill={closed ? "#ffcf66" : "#edf2f7"}
        />
        <path d="M459 260l32 32m0-32-32 32" />
      </g>
      <g
        textAnchor="middle"
        fontSize="16"
        fontWeight="500"
        fill="var(--foreground)"
      >
        <text x="104" y="29">
          Кнопка S1
        </text>
        <text x="247" y="29">
          ПЛК
        </text>
        <text x="377" y="29">
          Реле K1
        </text>
        <g fill="white" fontSize="14">
          <text x="217" y="91">
            DI
          </text>
          <text x="277" y="91">
            DQ
          </text>
        </g>
        {[111, 276].map((y) => (
          <g key={y}>
            <text x="29" y={y - 15}>
              +24 В
            </text>
            <text x="511" y={y - 15}>
              0 В
            </text>
          </g>
        ))}
        <text x="335" y="74">
          A1
        </text>
        <text x="419" y="74">
          A2
        </text>
        <text x="337" y="306">
          13
        </text>
        <text x="417" y="306">
          14
        </text>
        <text x="377" y="348">
          Контакт K1
        </text>
        <text x="475" y="348">
          H1
        </text>
        <text x="104" y="148" fill={pressed ? live : undefined}>
          {pressed ? "Нажата" : "Отпущена"}
        </text>
        <text x="475" y="211" fill={closed ? "#b8780d" : undefined}>
          {closed ? "Горит" : "Не горит"}
        </text>
        <text x="33" y="252" textAnchor="start">
          Цепь лампы
        </text>
      </g>
    </svg>
  );
}
