/**
 * Stained glass, drawn from the quiz itself. The same quiz always gets the
 * same window, so each one is recognisable without anybody uploading artwork.
 */
const panes = ["#a00035", "#c8254f", "#e0a526", "#f3c95a", "#1f4e8c", "#4d8fc4", "#2f7d5b", "#f7ecd0", "#5b3a86"];
const lead = "#15101f";
const unlit = "#26395e";

function seeded(text: string) {
  let state = 2166136261;
  for (const letter of text) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Fills whatever box it is given. */
export function GlassWindow({ seed, className }: { seed: string; className?: string }) {
  const random = seeded(seed);
  const rays = 12 + Math.floor(random() * 5);
  const centre = { x: 200 + (random() - 0.5) * 110, y: 150 + random() * 60 };
  const rings = [30, 72, 126, 196, 420];
  const turn = random() * Math.PI;
  const point = rings.map((radius, ring) => Array.from({ length: rays }, (_, ray) => {
    const loose = ring === 0 || ring === rings.length - 1 ? 0 : 1;
    const angle = turn + ((ray + loose * (random() - 0.5) * 0.55) / rays) * Math.PI * 2;
    const reach = radius * (1 + loose * (random() - 0.5) * 0.24);
    return [round(centre.x + Math.cos(angle) * reach), round(centre.y + Math.sin(angle) * reach)];
  }));
  const colours: string[][] = [];
  const cells = rings.slice(1).flatMap((_, ring) => Array.from({ length: rays }, (__, ray) => {
    const taken = [colours[ring]?.[ray - 1], colours[ring - 1]?.[ray]];
    let colour = panes[Math.floor(random() * panes.length)];
    while (taken.includes(colour)) colour = panes[(panes.indexOf(colour) + 1) % panes.length];
    (colours[ring] ??= [])[ray] = colour;
    const next = (ray + 1) % rays;
    return <polygon fill={colour} key={`${ring}-${ray}`} points={[point[ring][ray], point[ring][next], point[ring + 1][next], point[ring + 1][ray]].join(" ")} />;
  }));
  const id = `light-${seed.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <svg aria-hidden="true" className={className} preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 300">
      <defs>
        <radialGradient cx={centre.x / 400} cy={centre.y / 300} id={id} r="0.75">
          <stop offset="0" stopColor="#fff8dc" stopOpacity="0.62" />
          <stop offset="0.45" stopColor="#fff8dc" stopOpacity="0.1" />
          <stop offset="1" stopColor={lead} stopOpacity="0.42" />
        </radialGradient>
      </defs>
      <g stroke={lead} strokeLinejoin="round" strokeWidth="4.5">
        {cells}
        <circle cx={centre.x} cy={centre.y} fill="#f7ecd0" r="30" />
        <path d={`M${centre.x} ${centre.y - 30}v60M${centre.x - 28} ${centre.y - 9}h56`} />
      </g>
      <rect fill={`url(#${id})`} height="300" width="400" />
    </svg>
  );
}

/** A round window with one pane for each question. Right answers light up. */
export function ScoreWindow({ correct, total, className, paneClass }: { correct: number; total: number; className?: string; paneClass?: string }) {
  const at = (radius: number, angle: number) => `${round(150 + Math.cos(angle) * radius)} ${round(150 + Math.sin(angle) * radius)}`;
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 300 300">
      <circle cx="150" cy="150" fill={lead} r="149" />
      <g stroke={lead} strokeLinejoin="round" strokeWidth="5">
        {Array.from({ length: total }, (_, index) => {
          const from = -Math.PI / 2 + (index / total) * Math.PI * 2;
          const to = -Math.PI / 2 + ((index + 1) / total) * Math.PI * 2;
          const middle = (from + to) / 2;
          const wide = total < 3 ? 1 : 0;
          const lit = index < correct;
          return (
            <g className={lit ? paneClass : undefined} key={index} style={lit ? { animationDelay: `${250 + index * Math.min(170, 1700 / total)}ms` } : undefined}>
              <path d={`M${at(74, from)}L${at(112, from)}Q${at(124, middle)} ${at(112, to)}L${at(74, to)}A74 74 0 ${wide} 0 ${at(74, from)}Z`} fill={lit ? panes[index % 7] : unlit} />
              <path d={`M${at(112, from)}Q${at(124, middle)} ${at(112, to)}L${at(141, to)}A141 141 0 ${wide} 0 ${at(141, from)}Z`} fill={lit ? panes[(index + 3) % 7] : "#1c2c4c"} />
            </g>
          );
        })}
      </g>
      <circle cx="150" cy="150" fill="#14294d" r="70" />
    </svg>
  );
}

const boxes = [["#c8254f", "#8c0f33"], ["#e0a526", "#a87206"], ["#4d8fc4", "#1f4e8c"]];

/** A wrapped present. The lid is separate so it can lift. */
export function GiftBox({ index, className, lidClass }: { index: number; className?: string; lidClass?: string }) {
  const [light, dark] = boxes[index % boxes.length];
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 120 120">
      <path d="M14 54h92v58H14z" fill={dark} />
      <path d="M52 54h16v58H52z" fill="#f7ecd0" />
      <g className={lidClass}>
        <path d="M60 32C50 8 22 12 30 26c4 6 18 8 30 6 12 2 26 0 30-6C98 12 70 8 60 32z" fill="none" stroke="#f7ecd0" strokeWidth="6" />
        <path d="M8 34h104v20H8z" fill={light} />
        <path d="M52 34h16v20H52z" fill="#fff" />
      </g>
    </svg>
  );
}
