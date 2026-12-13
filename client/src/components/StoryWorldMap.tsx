import { useMemo } from "react";
import type { StoryAtlasNode } from "@shared/visual-intelligence";

interface StoryWorldMapProps {
  nodes: StoryAtlasNode[];
  selectedClusterId: string | null;
  onSelectNode: (node: StoryAtlasNode) => void;
  focusView: "world" | "india" | "europe";
  compact?: boolean;
}

// Equirectangular projection helpers onto 960x460 canvas
function projectLon(lon: number): number {
  return ((lon + 180) / 360) * 960;
}

function projectLat(lat: number): number {
  return ((90 - lat) / 180) * 460;
}

// Simplified clean cartographic continent paths in [lon, lat] projected to 960x460
function poly(coords: Array<[number, number]>): string {
  return (
    coords
      .map(([lon, lat], idx) => `${idx === 0 ? "M" : "L"}${projectLon(lon).toFixed(1)},${projectLat(lat).toFixed(1)}`)
      .join(" ") + " Z"
  );
}

const CONTINENT_PATHS = [
  // North America
  poly([
    [-168, 66], [-140, 70], [-95, 72], [-78, 63], [-55, 52], [-66, 44], [-75, 36],
    [-81, 25], [-90, 29], [-97, 25], [-95, 18], [-83, 10], [-78, 8], [-86, 12],
    [-105, 20], [-117, 32], [-125, 48], [-138, 59], [-162, 58],
  ]),
  // South America
  poly([
    [-78, 10], [-62, 11], [-50, 1], [-35, -6], [-40, -21], [-53, -33], [-65, -43],
    [-69, -55], [-74, -52], [-73, -36], [-71, -18], [-81, -5], [-79, 4],
  ]),
  // Europe (incl. UK & Scandinavia)
  poly([
    [-10, 36], [-9, 43], [-2, 44], [-5, 49], [2, 51], [8, 54], [6, 61], [15, 69],
    [28, 71], [38, 67], [40, 55], [32, 46], [26, 41], [22, 37], [15, 38], [8, 44],
    [3, 42], [-5, 36],
  ]),
  // UK & Ireland
  poly([[-6, 50], [-5, 58], [-1, 58], [2, 52], [-2, 50]]),
  // Africa
  poly([
    [-17, 15], [-12, 28], [-5, 36], [11, 37], [25, 32], [33, 31], [43, 12], [51, 11],
    [41, -2], [40, -15], [33, -26], [20, -35], [14, -22], [11, -6], [8, 4], [-8, 5], [-16, 11],
  ]),
  // Asia + Detailed Indian Subcontinent + SE Asia
  poly([
    [28, 42], [40, 44], [52, 40], [56, 26], [62, 25], [68, 23], [72, 19], [77, 8],
    [80, 13], [86, 20], [91, 22], [97, 16], [103, 2], [109, 12], [114, 22], [122, 31],
    [129, 36], [140, 42], [155, 58], [170, 66], [135, 72], [95, 74], [60, 70], [42, 65], [36, 48],
  ]),
  // Japan Archipelago
  poly([[130, 31], [136, 34], [141, 41], [145, 44], [141, 45], [138, 37], [131, 33]]),
  // Australia
  poly([
    [114, -22], [129, -14], [142, -11], [153, -26], [150, -37], [138, -35], [122, -34], [115, -33],
  ]),
];

export function StoryWorldMap({
  nodes,
  selectedClusterId,
  onSelectNode,
  focusView,
  compact = false,
}: StoryWorldMapProps) {
  const viewBox =
    focusView === "india"
      ? "610 105 145 110" // India & South Asia focus
      : focusView === "europe"
      ? "415 55 150 110" // Europe & North Sea focus
      : "0 15 960 420";   // Global edition

  const pinScale = focusView === "world" ? 1 : 0.34;

  // Jitter overlapping pins slightly using deterministic spiral offset
  const positionedNodes = useMemo(() => {
    const coordCount = new Map<string, number>();
    return nodes.map((node) => {
      const key = `${node.eventLocation.lat.toFixed(1)},${node.eventLocation.lon.toFixed(1)}`;
      const seen = coordCount.get(key) || 0;
      coordCount.set(key, seen + 1);
      const angle = seen * 2.1;
      const offsetRadius = seen === 0 ? 0 : (focusView === "world" ? 9 : 3.2) * Math.min(seen, 3);
      const cx = projectLon(node.eventLocation.lon) + Math.cos(angle) * offsetRadius;
      const cy = projectLat(node.eventLocation.lat) + Math.sin(angle) * offsetRadius;
      return { node, cx, cy };
    });
  }, [nodes, focusView]);

  return (
    <div className="relative border border-border bg-card rounded-[2px] overflow-hidden">
      <svg
        viewBox={viewBox}
        className={`w-full ${
          compact ? "h-[240px] sm:h-[260px]" : "h-[320px] sm:h-[380px] lg:h-[420px]"
        } select-none transition-all duration-300`}
        role="img"
        aria-label="Interactive Cartographic Map of News Events and Reporting Locations"
      >
        {/* Subtle ocean tint */}
        <rect x="0" y="0" width="960" height="460" fill="hsl(var(--background))" />

        {/* Latitude & Longitude Graticule Lines */}
        {[-60, -30, 0, 30, 60].map((lat) => (
          <line
            key={`lat-${lat}`}
            x1="0"
            x2="960"
            y1={projectLat(lat)}
            y2={projectLat(lat)}
            stroke="hsl(var(--border))"
            strokeWidth={0.6 * pinScale}
            strokeDasharray={`${3 * pinScale} ${4 * pinScale}`}
            opacity={0.7}
          />
        ))}
        {[-120, -60, 0, 60, 120].map((lon) => (
          <line
            key={`lon-${lon}`}
            x1={projectLon(lon)}
            x2={projectLon(lon)}
            y1="0"
            y2="460"
            stroke="hsl(var(--border))"
            strokeWidth={0.6 * pinScale}
            strokeDasharray={`${3 * pinScale} ${4 * pinScale}`}
            opacity={0.7}
          />
        ))}

        {/* Landmasses */}
        <g>
          {CONTINENT_PATHS.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="hsl(var(--secondary))"
              stroke="hsl(var(--border))"
              strokeWidth={1 * pinScale}
            />
          ))}
        </g>

        {/* Story Event Nodes */}
        <g>
          {positionedNodes.map(({ node, cx, cy }) => {
            const isSelected = node.clusterId === selectedClusterId;
            const r = (4.8 + Math.min(node.totalSources, 6) * 1.15) * pinScale;
            const fill =
              node.biasSummary.dominantBias === "left"
                ? "hsl(var(--bias-left))"
                : node.biasSummary.dominantBias === "right"
                ? "hsl(var(--bias-right))"
                : "hsl(var(--bias-center))";

            return (
              <g
                key={node.clusterId}
                transform={`translate(${cx}, ${cy})`}
                className="cursor-pointer group"
                onClick={() => onSelectNode(node)}
                role="button"
                tabIndex={0}
                aria-label={`${node.eventLocation.label}: ${node.title}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectNode(node);
                  }
                }}
              >
                {isSelected && (
                  <circle
                    r={r + 5 * pinScale}
                    fill="none"
                    stroke="hsl(var(--foreground))"
                    strokeWidth={1.6 * pinScale}
                    strokeDasharray={`${2.5 * pinScale} ${2 * pinScale}`}
                  />
                )}
                <circle
                  r={r}
                  fill={fill}
                  fillOpacity={isSelected ? 0.96 : 0.82}
                  stroke="hsl(var(--card))"
                  strokeWidth={1.4 * pinScale}
                />
                {node.totalSources >= 2 && (
                  <text
                    y={3.2 * pinScale}
                    textAnchor="middle"
                    fill="#FDFCFA"
                    fontSize={8.5 * pinScale}
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                    pointerEvents="none"
                  >
                    {node.totalSources}
                  </text>
                )}
                <title>
                  {`${node.eventLocation.label} · ${node.title} (${node.totalSources} sources)`}
                </title>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Bottom Legend Bar */}
      <div className="px-4 py-2.5 border-t border-border bg-secondary/35 flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[hsl(var(--bias-center))] inline-block" />
            Balanced / Center-Led
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[hsl(var(--bias-left))] inline-block" />
            Left-Weighted Coverage
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[hsl(var(--bias-right))] inline-block" />
            Right-Weighted Coverage
          </span>
        </div>
        <span className="font-mono-tabular text-[10px] uppercase tracking-wider">
          Pin size &amp; numeral = distinct covering outlets · Click pin to inspect
        </span>
      </div>
    </div>
  );
}
