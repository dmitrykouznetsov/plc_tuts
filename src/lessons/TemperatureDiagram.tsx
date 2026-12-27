import type { temperatureState } from "./temperature";

export function TemperatureDiagram({
  state,
}: {
  state: ReturnType<typeof temperatureState>;
}) {
  const {
    sensor_temp: t,
    setpoint,
    enable,
    alarm,
    heater_on,
    cooler_on,
    seconds,
    error,
  } = state;
  const muted = "var(--muted-foreground)",
    ink = "var(--foreground)",
    steel = "#8796aa";
  const warm = "#e97732",
    cold = "var(--blue)",
    red = "#df4854";
  const accent = alarm
    ? red
    : !enable
      ? muted
      : heater_on
        ? warm
        : cooler_on
          ? cold
          : ink;
  const position = (v: number) =>
    Math.min(474, Math.max(46, 260 + (v - setpoint) * 30));
  const status = !enable
    ? "Отключено"
    : alarm
      ? "Авария"
      : heater_on
        ? "Нагрев"
        : cooler_on
          ? "Охлаждение"
          : state.demand
            ? "Ожидание"
            : "Зона покоя";
  return (
    <svg
      viewBox="0 0 520 438"
      role="img"
      aria-label={`Камера: ${t} °C. ${status}. Таймер: ${seconds} из 5 секунд.`}
      style={{ width: "100%", display: "block" }}
      fill={ink}
      textAnchor="middle"
      fontSize="17"
    >
      <defs>
        <pattern
          id="temp-grid"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="8" cy="8" r="1" fill={steel} opacity=".25" />
        </pattern>
      </defs>
      <rect x="19" y="12" width="482" height="236" fill="url(#temp-grid)" />
      <rect
        x="44"
        y="38"
        width="432"
        height="185"
        rx="20"
        fill="var(--card)"
        stroke={steel}
        strokeWidth="3"
      />
      <rect
        x="54"
        y="48"
        width="412"
        height="165"
        rx="12"
        fill={accent}
        fillOpacity=".045"
        stroke={steel}
      />
      <path d="M70 225h40m300 0h40" stroke={steel} strokeWidth="8" />
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M109 38V22H260V72" stroke={steel} strokeWidth="3" />
        <rect x="254" y="51" width="12" height="34" rx="6" fill={steel} />
        <circle cx="260" cy="83" r="6" fill={accent} />
        <g stroke={heater_on ? warm : steel} strokeWidth="6">
          <path d="M83 148V91a8 8 0 0 1 16 0v49a8 8 0 0 0 16 0V91a8 8 0 0 1 16 0v49a8 8 0 0 0 16 0V83" />
        </g>
        <g transform="translate(405 115)" stroke={cooler_on ? cold : steel}>
          <circle r="40" strokeWidth="3" />
          {[0, 90, 180, 270].map((a) => (
            <path
              key={a}
              transform={`rotate(${a})`}
              d="M-4 -7Q-23 -36 2 -32Q21 -30 5 -7Z"
              fill={cooler_on ? cold : steel}
            />
          ))}
          <circle r="6" strokeWidth="3" />
        </g>
      </g>
      <text x="115" y="189" fill={heater_on ? warm : muted}>
        Нагрев
      </text>
      <text x="405" y="189" fill={cooler_on ? cold : muted}>
        Охлаждение
      </text>
      <text x="260" y="144" fontSize="43" fontWeight="650" fill={accent}>
        {t} °C
      </text>
      <text x="260" y="188" fontWeight="600" fill={accent}>
        {status}
      </text>
      <text x="260" y="264">
        Уставка {setpoint} °C
      </text>
      <path
        d="M46 294H474"
        stroke={steel}
        strokeWidth="5"
        strokeLinecap="round"
        opacity=".55"
      />
      <rect
        x="200"
        y="285"
        width="120"
        height="18"
        rx="5"
        fill="#41b693"
        fillOpacity=".32"
      />
      {[18, 20, 22].map((v) => (
        <g key={v}>
          <path d={`M${position(v)} 282v24`} stroke={muted} strokeWidth="2" />
          <text x={position(v)} y="330">
            {v}°
          </text>
        </g>
      ))}
      <circle
        cx={position(t)}
        cy="294"
        r="9"
        fill={accent}
        stroke="var(--card)"
        strokeWidth="2"
      />
      <text x="99" y="330" fill={muted}>
        Холоднее
      </text>
      <text x="421" y="330" fill={muted}>
        {t > 27 ? `> 27 °C` : "Теплее"}
      </text>
      <g textAnchor="start">
        <text x="42" y="378">
          Задержка нагрева
        </text>
        <text x="42" y="410" fontSize="16" fill={muted}>
          Ошибка:{" "}
          {enable ? `${error > 0 ? "+" : ""}${error} °C` : "не вычисляется"}
        </text>
      </g>
      <text x="478" y="378" textAnchor="end" fontWeight="600">
        {seconds} / 5 с
      </text>
      {[0, 1, 2, 3, 4].map((n) => (
        <rect
          key={n}
          x={284 + n * 40}
          y="397"
          width="34"
          height="10"
          rx="4"
          fill={n < seconds ? warm : steel}
          opacity={n < seconds ? 1 : 0.35}
        />
      ))}
    </svg>
  );
}
