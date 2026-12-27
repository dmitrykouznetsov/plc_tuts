import type { Equipment } from "./scl";
import type { Rung } from "./robot";

export function EquipmentView({
  device,
  signals,
  targets,
}: {
  device: Equipment;
  signals: string[];
  targets: string[];
}) {
  const detail = [...signals, ...targets].join(" ");
  const accent = (re: RegExp) => (re.test(detail) ? "var(--blue)" : "#8796a8");
  const names = {
    tank: "Резервуар",
    belt: "Конвейер",
    drive: "Привод",
    flow: "Связи сигналов",
  };
  const short = (t: string) => (t.length > 18 ? t.slice(0, 16) + "…" : t);
  return (
    <svg
      viewBox="0 0 420 190"
      role="img"
      aria-label={names[device]}
      className="equipment"
    >
      <g stroke="#65778c" strokeWidth="3" fill="none" strokeLinejoin="round">
        {device === "tank" ? (
          <>
            <path d="M126 44V149H288V44" />
            <path
              d="M138 77H277M138 126H277"
              strokeDasharray="5 5"
              strokeWidth="1"
            />
            <path d="M47 30H179V65m109 73h99" />
            <path
              d="M79 18l32 24V18L79 42Z"
              fill={accent(/valve|клапан|fill/i)}
            />
            <circle cx="341" cy="138" r="19" fill={accent(/pump|насос/i)} />
            <path d="M335 129l15 9-15 9z" fill="white" stroke="none" />
            {[77, 126].map((y, i) => (
              <rect
                key={y}
                x="280"
                y={y - 6}
                width="17"
                height="12"
                fill={accent(i ? /low|min|ниж/i : /high|max|верх/i)}
              />
            ))}
          </>
        ) : device === "belt" ? (
          <>
            <rect
              x="36"
              y="112"
              width="348"
              height="35"
              rx="17"
              stroke={accent(/mot|belt|conv|двиг/i)}
            />
            {Array.from({ length: 11 }, (_, n) => (
              <circle key={n} cx={54 + 31 * n} cy="129" r="10" />
            ))}
            <path d="M70 148v18m279-18v18M165 80h86l-11-11m11 11-11 11" />
            <rect
              x="315"
              y="38"
              width="22"
              height="29"
              fill={accent(/box|end|sensor|датчик/i)}
            />
            <path d="M326 67v45" strokeDasharray="3 4" />
          </>
        ) : device === "drive" ? (
          <>
            <path d="M83 146H325M143 145v-19m114 19v-19M275 88h70" />
            <rect
              x="108"
              y="47"
              width="170"
              height="82"
              rx="15"
              stroke={accent(/motor|drive|start|пуск/i)}
            />
            <path d="M128 62h130M128 114h130M158 47V30h67v17" />
            <text x="193" y="97" stroke="none" fontSize="24">
              М
            </text>
          </>
        ) : (
          <path d="M210 49v23m-7-7 7 7 7-7M210 116v23m-7-7 7 7 7-7" />
        )}
      </g>
      {device === "flow" ? (
        <>
          {[
            signals.map(short).join(" · ") || "Исходное выражение",
            "Логика ПЛК",
            targets.map(short).join(" · "),
          ].map((s, i) => (
            <g key={i}>
              <rect
                x="32"
                y={10 + 67 * i}
                width="356"
                height="38"
                rx="7"
                fill="var(--wash)"
              />
              <text x="210" y={34 + 67 * i}>
                {s.length > 39 ? s.slice(0, 37) + "…" : s}
              </text>
            </g>
          ))}
        </>
      ) : (
        <text x="210" y="185">
          {names[device]}
        </text>
      )}
    </svg>
  );
}

export function Ladder({ row }: { row: Rung }) {
  if (!row.paths.length) return <code className="expression">{row.kind}</code>;
  const height = row.paths.length * 46 + 4,
    block = row.kind.endsWith("s") || ["MOV", "SUB", "RST"].includes(row.kind);
  const known = row.paths.every((p) => p.every((b) => b.value !== undefined));
  const active =
    known && row.paths.some((p) => p.every((b) => b.value !== !!b.nc));
  const live = (on: boolean) => (on ? "var(--blue)" : "currentColor");
  const desc = row.paths
    .map((p) => p.map((b) => (b.nc ? "NOT " : "") + b.name).join(" AND "))
    .join(" OR ");
  return (
    <svg
      viewBox={`0 0 500 ${height}`}
      role="img"
      aria-label={desc}
      className="ladder"
      stroke="currentColor"
      strokeWidth="1.65"
      fill="none"
    >
      <title>{desc}</title>
      <path d={`M4 4V${height - 4} M496 4V${height - 4} M4 31H16`} />
      {row.paths.map((path, j) => {
        const y = 31 + j * 46,
          w = 390 / (path.length || 1);
        return (
          <g key={j}>
            {j > 0 && <path d={`M16 ${y}v-46 M406 ${y}v-46`} />}
            {!path.length && <path d={`M16 ${y}H406`} />}
            {path.map((b, k) => {
              const x = 16 + (k + 0.5) * w,
                before =
                  known && path.slice(0, k).every((t) => t.value !== !!t.nc),
                after = before && b.value !== !!b.nc;
              return (
                <g key={k}>
                  <text
                    x={x}
                    y={y - 17}
                    textLength={b.name.length * 7 > w - 6 ? w - 6 : undefined}
                    lengthAdjust="spacingAndGlyphs"
                  >
                    {b.name}
                  </text>
                  <path
                    d={`M${x - w / 2} ${y}H${x - 6}`}
                    stroke={live(before)}
                  />
                  <path
                    d={
                      `M${x - 6} ${y - 9}v18m12-18v18M${x + 6} ${y}H${x + w / 2}` +
                      (b.nc ? `M${x - 10} ${y + 10}l20-20` : "")
                    }
                    stroke={live(after)}
                  />
                </g>
              );
            })}
          </g>
        );
      })}
      <g stroke={live(active)}>
        <path
          d={
            block
              ? "M406 31H418M418 19h60v24h-60zM478 31h18"
              : "M406 31h29M441 20Q429 31 441 42M455 20Q467 31 455 42M461 31h35"
          }
        />
        {row.kind !== "coil" && (
          <text x="448" y="35">
            {row.kind.endsWith("s") ? "TON" : row.kind}
          </text>
        )}
        {row.kind.endsWith("s") && (
          <text x="448" y="13">
            {row.kind}
          </text>
        )}
      </g>
    </svg>
  );
}
