/**
 * The pipeline as a drawing: data to pack, both sides twice, the Judge, then
 * code. Drawn twice, across for desktop and down for phones, so the words stay
 * readable.
 */
type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  lines: string[];
  dot?: string;
};

function Node({ x, y, w, h, title, lines, dot }: Box) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        width={w}
        height={h}
        rx="14"
        fill="#fff"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeOpacity="0.35"
      />
      {dot && <circle cx="22" cy="28" r="5.5" className={dot} />}
      <text
        x={dot ? 36 : 18}
        y="34"
        fontSize="19"
        fontWeight="500"
        fill="currentColor"
      >
        {title}
      </text>
      {lines.map((l, i) => (
        <text
          key={l}
          x="18"
          y={60 + i * 19}
          fontSize="14"
          className="fill-quiet"
        >
          {l}
        </text>
      ))}
    </g>
  );
}

const Flow = ({ d }: { d: string }) => (
  <path
    d={d}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeDasharray="1.5 5"
    strokeLinecap="round"
    markerEnd="url(#tip)"
    className="flow"
  />
);

const Tip = () => (
  <defs>
    <marker
      id="tip"
      viewBox="0 0 8 8"
      refX="7"
      refY="4"
      markerWidth="7"
      markerHeight="7"
      orient="auto"
    >
      <path d="M0 0 8 4 0 8Z" fill="currentColor" />
    </marker>
  </defs>
);

const TEXT = {
  data: ["Yahoo Finance prices", "Google News headlines", "Bank filings"],
  pack: ["F1 to F35: facts", "N1…: headlines", "NOTE1…: warnings"],
  bull: ["Opens, then answers", "the Bear"],
  bear: ["Opens, then answers", "the Bull"],
  judge: ["Picks 3 factors,", "weighs them, up to", "3 votes"],
  code: ["Adds up the weights,", "sets the stance and", "the confidence"],
};
const LABEL =
  "The pipeline: sources become a numbered data pack; the Bull and the Bear each argue from it and answer each other; the Judge weighs the factors; code sets the published stance. Every answer is checked, and a failed one is redone once.";

export function Pipeline() {
  return (
    <div data-ground="dark" className="card-blue text-fg">
      <div className="dots" />
      {/* Its own drawing: a hidden one can't lend its arrowhead. */}
      <svg aria-hidden className="absolute size-0">
        <Tip />
      </svg>
      <svg
        viewBox="0 0 1160 400"
        role="img"
        aria-label={LABEL}
        className="hidden w-full lg:block"
      >
        <Node x={2} y={130} w={196} h={126} title="Sources" lines={TEXT.data} />
        <Node
          x={246}
          y={130}
          w={184}
          h={126}
          title="Data pack"
          lines={TEXT.pack}
        />
        <Node
          x={492}
          y={40}
          w={186}
          h={106}
          title="Bull"
          lines={TEXT.bull}
          dot="fill-bull"
        />
        <Node
          x={492}
          y={240}
          w={186}
          h={106}
          title="Bear"
          lines={TEXT.bear}
          dot="fill-bear-fill"
        />
        <Node
          x={738}
          y={130}
          w={182}
          h={126}
          title="Judge"
          lines={TEXT.judge}
          dot="fill-judge"
        />
        <Node x={972} y={130} w={186} h={126} title="Code" lines={TEXT.code} />
        <Flow d="M200 193 H242" />
        <Flow d="M432 178 C462 178 458 94 488 94" />
        <Flow d="M432 208 C462 208 458 292 488 292" />
        <Flow d="M572 148 V236" />
        <Flow d="M600 238 V150" />
        <Flow d="M680 94 C712 94 704 178 734 178" />
        <Flow d="M680 292 C712 292 704 208 734 208" />
        <Flow d="M922 193 H968" />
        <text x="492" y="378" fontSize="14" className="fill-quiet">
          Every answer is checked. One that fails is redone once, and what still
          fails is marked on the page.
        </text>
      </svg>
      <svg
        viewBox="0 0 320 800"
        role="img"
        aria-label={LABEL}
        className="mx-auto w-full max-w-sm lg:hidden"
      >
        <Node x={40} y={2} w={240} h={124} title="Sources" lines={TEXT.data} />
        <Node
          x={40}
          y={162}
          w={240}
          h={124}
          title="Data pack"
          lines={TEXT.pack}
        />
        <Node
          x={1}
          y={336}
          w={150}
          h={104}
          title="Bull"
          lines={["Opens, then", "answers the Bear"]}
          dot="fill-bull"
        />
        <Node
          x={169}
          y={336}
          w={150}
          h={104}
          title="Bear"
          lines={["Opens, then", "answers the Bull"]}
          dot="fill-bear-fill"
        />
        <Node
          x={40}
          y={490}
          w={240}
          h={124}
          title="Judge"
          lines={TEXT.judge}
          dot="fill-judge"
        />
        <Node x={40} y={650} w={240} h={124} title="Code" lines={TEXT.code} />
        <Flow d="M160 128 V158" />
        <Flow d="M120 288 C120 312 76 308 76 332" />
        <Flow d="M200 288 C200 312 244 308 244 332" />
        <Flow d="M76 442 C76 466 120 462 120 486" />
        <Flow d="M244 442 C244 466 200 462 200 486" />
        <Flow d="M160 616 V646" />
      </svg>
      <p className="mt-4 text-small text-quiet lg:hidden">
        Every answer is checked. One that fails is redone once, and what still
        fails is marked on the page.
      </p>
    </div>
  );
}
