import type { snapshot } from "./robot";
export function Robot({ scene, inputs, outputs }: ReturnType<typeof snapshot>) {
  const arm = `M300 204L${scene.elbow}L${scene.tool}`;
  return (
    <svg
      id="cell"
      viewBox="0 0 600 300"
      role="img"
      aria-labelledby="description"
    >
      <title id="description">{scene.story}</title>
      <defs>
        <pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="9" r=".85" fill="#dde4ec" />
        </pattern>
        <pattern
          id="rollers"
          width="22"
          height="24"
          patternUnits="userSpaceOnUse"
          x="14"
          y="208"
        >
          <circle
            cx="11"
            cy="12"
            r="7"
            fill="#fff"
            stroke="#8292a5"
            strokeWidth="1.6"
          />
          <circle cx="11" cy="12" r="2.5" fill="#8292a5" />
        </pattern>
        <marker
          id="arrow"
          markerWidth="6"
          markerHeight="6"
          refX="5"
          refY="3"
          orient="auto"
        >
          <path d="M0 0L6 3 0 6z" fill="currentColor" />
        </marker>
      </defs>
      <rect width="600" height="250" fill="url(#dots)" />
      <path d="M12 250H588" stroke="#cad3dd" strokeWidth="2" />
      <g stroke="#53657b" strokeWidth="2" fill="#d8e0ea">
        <path d="M39 229v20h12v-20m116 0v20h12v-20" />
        <rect x="14" y="208" width="190" height="24" rx="12" />
        <rect
          x="14"
          y="208"
          width="190"
          height="24"
          rx="12"
          fill="url(#rollers)"
        />
        <path d="M418 210h155v36H418z" fill="#eef2f6" />
        <path d="M423 218h17v22h-17zm64 0h17v22h-17zm64 0h17v22h-17z" />
        <rect x="410" y="208" width="171" height="10" rx="2" />
        <rect x="410" y="240" width="171" height="9" rx="2" />
        <path d="M267 241l9-39h48l9 39z" />
        <rect x="256" y="238" width="88" height="11" rx="3" fill="#586d86" />
      </g>
      <path
        d={scene.route}
        stroke="currentColor"
        strokeWidth="2.5"
        strokeDasharray="6 5"
        fill="none"
        markerEnd="url(#arrow)"
      />
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={arm} stroke="#354961" strokeWidth="31" />
        <path d={arm} stroke="#d6dfeb" strokeWidth="26" />
      </g>
      <g fill="#fff" stroke="#354961" strokeWidth="3">
        <circle cx="300" cy="204" r="23" />
        <circle cx="300" cy="204" r="12" fill="#647890" />
        <g transform={`translate(${scene.elbow})`}>
          <circle r="19" />
          <circle r="8" fill="#647890" />
        </g>
        <g transform={`translate(${scene.tool})`}>
          <path d="M-6 6h12v19H-6z" fill="#c3cfde" />
          <circle r="14" />
          <circle r="5" fill="#647890" />
          <path
            fill={outputs.Gripper_Act ? "currentColor" : "#354961"}
            d="M-8 23H8l8 9H-16z"
            stroke="none"
          />
        </g>
      </g>
      <g transform={`translate(${scene.box})`}>
        <rect
          x="-29"
          width="58"
          height="44"
          rx="3"
          fill="#f0bf7b"
          stroke="#95652f"
          strokeWidth="2"
        />
        <path d="M-6 1H6v16l-6-3-6 3z" fill="#ffe0ab" />
        <path d="M10 29h11m-11 5h7" stroke="#95652f" strokeWidth="2" />
      </g>
      <g color={inputs.Box_At_Pick ? "currentColor" : "#8999ab"}>
        <path
          d="M198 186H177"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
        <rect x="193" y="176" width="12" height="32" rx="3" fill="#40536b" />
        <circle cx="199" cy="185" r="3.5" fill="currentColor" />
      </g>
      <g id="belt">
        <text x="108" y="279">
          Конвейер
        </text>
      </g>
      <g id="robot">
        <text x="300" y="279">
          Робот
        </text>
      </g>
      <g id="pallet">
        <text x="495" y="279">
          Поддон
        </text>
      </g>
    </svg>
  );
}
