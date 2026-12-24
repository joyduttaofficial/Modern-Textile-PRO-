import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  geoDistance,
  geoGraticule10,
  geoNaturalEarth1,
  geoOrthographic,
  geoPath,
} from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Clock,
  Globe,
  Map as MapIcon,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
import type { SiteVisit, Tenant } from '../../lib/types.ts';
import { resolveTenantCountry } from '../../lib/countries.ts';

type ProjectionMode = 'globe' | 'flat';
type TimeWindow = '1h' | '24h' | 'all';

interface CountryGeoMeta {
  name: string;
  coords: [number, number]; // [lon, lat]
  isoNumeric: string[];
}

const COUNTRY_COORDS: Record<string, CountryGeoMeta> = {
  BD: { name: 'Bangladesh', coords: [90.3563, 23.685], isoNumeric: ['050'] },
  IN: { name: 'India', coords: [78.9629, 20.5937], isoNumeric: ['356'] },
  PK: { name: 'Pakistan', coords: [69.3451, 30.3753], isoNumeric: ['586'] },
  NP: { name: 'Nepal', coords: [84.124, 28.3949], isoNumeric: ['524'] },
  LK: { name: 'Sri Lanka', coords: [80.7718, 7.8731], isoNumeric: ['144'] },
  AE: { name: 'UAE', coords: [54.3773, 24.4539], isoNumeric: ['784'] },
  SA: { name: 'Saudi Arabia', coords: [45.0792, 23.8859], isoNumeric: ['682'] },
  MY: { name: 'Malaysia', coords: [101.9758, 4.2105], isoNumeric: ['458'] },
  GB: { name: 'United Kingdom', coords: [-0.1276, 51.5072], isoNumeric: ['826'] },
  US: { name: 'United States', coords: [-95.7129, 37.0902], isoNumeric: ['840'] },
  OTHER: { name: 'Other / Global', coords: [10.0, 48.0], isoNumeric: [] },
  GLOBAL: { name: 'Global', coords: [12.0, 45.0], isoNumeric: [] },
};

const HUB_COORDS: [number, number] = [90.3563, 23.685]; // Dhaka, Bangladesh

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'object' && val !== null) {
    const maybe = val as { seconds?: number; toMillis?: () => number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

interface CountryMarkerData {
  code: string;
  name: string;
  coords: [number, number];
  totalCount: number;
  activeSessions: number;
  visitCount: number;
  tenantCount: number;
  topPath: string;
}

interface RealtimeWorldMapProps {
  visits: SiteVisit[];
  tenants: Tenant[];
  autoRefresh?: boolean;
  onToggleAutoRefresh?: () => void;
}

export const RealtimeWorldMap: React.FC<RealtimeWorldMapProps> = ({
  visits,
  tenants,
  autoRefresh = false,
  onToggleAutoRefresh,
}) => {
  const [mode, setMode] = useState<ProjectionMode>('globe');
  const [windowKey, setWindowKey] = useState<TimeWindow>('all');
  const [autoRotate, setAutoRotate] = useState(true);
  const [rotation, setRotation] = useState<[number, number]>([-68, -22]); // Centered on South Asia / Gulf / Europe
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [hoveredMarker, setHoveredMarker] = useState<{
    data: CountryMarkerData;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startRot: [number, number];
    startPan: [number, number];
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startRot: [-68, -22],
    startPan: [0, 0],
  });
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((z) => Math.max(0.85, Math.min(2.6, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Memoize parsed world GeoJSON once
  const countriesGeo = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
    return feature(topo, topo.objects.countries) as FeatureCollection<Geometry>;
  }, []);

  const graticuleGeo = useMemo(() => geoGraticule10(), []);

  // Gentle auto-rotation in 3D globe mode
  useEffect(() => {
    if (mode !== 'globe' || !autoRotate || hoveredMarker) return;
    let frameId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      if (!dragRef.current.active) {
        setRotation(([lon, lat]) => [((lon - dt * 0.008 + 540) % 360) - 180, lat]);
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [mode, autoRotate, hoveredMarker]);

  // Refresh time-window clock every 15s (keeps 60fps globe rotation free of memo thrashing)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [visits, windowKey]);

  const fiveMinAgo = nowMs - 5 * 60_000;

  const filteredVisits = useMemo(() => {
    if (windowKey === '1h') return visits.filter((v) => toMillis(v.createdAt) >= nowMs - 3600_000);
    if (windowKey === '24h') return visits.filter((v) => toMillis(v.createdAt) >= nowMs - 24 * 3600_000);
    return visits;
  }, [visits, windowKey, nowMs]);

  const activeSessionIds = useMemo(
    () => new Set(visits.filter((v) => toMillis(v.createdAt) >= fiveMinAgo).map((v) => v.sessionId)),
    [visits, fiveMinAgo]
  );

  // Aggregate real markers by country from visits + tenants
  const markers = useMemo<CountryMarkerData[]>(() => {
    const map = new Map<
      string,
      {
        visitCount: number;
        activeSet: Set<string>;
        tenantCount: number;
        paths: Map<string, number>;
      }
    >();

    for (const v of filteredVisits) {
      const code = COUNTRY_COORDS[v.countryHint] ? v.countryHint : 'GLOBAL';
      const entry = map.get(code) || {
        visitCount: 0,
        activeSet: new Set<string>(),
        tenantCount: 0,
        paths: new Map<string, number>(),
      };
      entry.visitCount += 1;
      if (toMillis(v.createdAt) >= fiveMinAgo) entry.activeSet.add(v.sessionId);
      entry.paths.set(v.path || '/', (entry.paths.get(v.path || '/') || 0) + 1);
      map.set(code, entry);
    }

    for (const t of tenants) {
      const code = resolveTenantCountry(t).code;
      const entry = map.get(code) || {
        visitCount: 0,
        activeSet: new Set<string>(),
        tenantCount: 0,
        paths: new Map<string, number>(),
      };
      entry.tenantCount += 1;
      map.set(code, entry);
    }

    return Array.from(map.entries())
      .map(([code, stat]) => {
        const meta = COUNTRY_COORDS[code] || COUNTRY_COORDS.GLOBAL;
        let topPath = '/';
        let maxP = 0;
        for (const [p, c] of stat.paths.entries()) {
          if (c > maxP) {
            maxP = c;
            topPath = p;
          }
        }
        return {
          code,
          name: meta.name,
          coords: meta.coords,
          totalCount: stat.activeSet.size || stat.visitCount || stat.tenantCount,
          activeSessions: stat.activeSet.size,
          visitCount: stat.visitCount,
          tenantCount: stat.tenantCount,
          topPath,
        };
      })
      .sort((a, b) => b.totalCount - a.totalCount);
  }, [filteredVisits, tenants, fiveMinAgo]);

  const highlightedIsoIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of markers) {
      const meta = COUNTRY_COORDS[m.code];
      if (meta) meta.isoNumeric.forEach((id) => set.add(id));
    }
    return set;
  }, [markers]);

  const topCountry = markers[0]?.name || '—';

  // Traffic mini-chart buckets matching selected window
  const trafficChartData = useMemo(() => {
    if (windowKey === '1h') {
      const buckets: Array<{ label: string; events: number }> = [];
      for (let i = 11; i >= 0; i -= 1) {
        const start = nowMs - (i + 1) * 5 * 60_000;
        const end = nowMs - i * 5 * 60_000;
        const count = visits.filter((v) => {
          const ts = toMillis(v.createdAt);
          return ts >= start && ts < end;
        }).length;
        buckets.push({ label: `${(i + 1) * 5}m`, events: count });
      }
      return buckets;
    }
    if (windowKey === '24h') {
      const buckets: Array<{ label: string; events: number }> = [];
      for (let i = 11; i >= 0; i -= 1) {
        const start = nowMs - (i + 1) * 2 * 3600_000;
        const end = nowMs - i * 2 * 3600_000;
        const count = visits.filter((v) => {
          const ts = toMillis(v.createdAt);
          return ts >= start && ts < end;
        }).length;
        buckets.push({ label: `${(i + 1) * 2}h`, events: count });
      }
      return buckets;
    }
    const dayMap = new Map<string, number>();
    for (const v of visits) {
      dayMap.set(v.dateKey, (dayMap.get(v.dateKey) || 0) + 1);
    }
    const arr: Array<{ label: string; events: number }> = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(nowMs - i * 86400_000).toISOString().slice(0, 10);
      arr.push({ label: d.slice(5), events: dayMap.get(d) || 0 });
    }
    return arr;
  }, [visits, windowKey, nowMs]);

  // Top pages right now
  const topPages = useMemo(() => {
    const map = new Map<string, { count: number; event: string; country: string }>();
    for (const v of filteredVisits) {
      const key = v.path || '/';
      const cur = map.get(key) || { count: 0, event: v.eventType, country: v.countryHint };
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .map(([path, info]) => ({
        path,
        count: info.count,
        label: info.event.replace('_', ' '),
        country: COUNTRY_COORDS[info.country]?.name || info.country,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredVisits]);

  // SVG viewport math
  const width = 760;
  const height = 420;

  const projection = useMemo(() => {
    if (mode === 'globe') {
      return geoOrthographic()
        .scale(178 * zoom)
        .translate([width / 2, height / 2])
        .rotate([rotation[0], rotation[1], 0])
        .clipAngle(90);
    }
    return geoNaturalEarth1()
      .scale(148 * zoom)
      .translate([width / 2 + pan[0], height / 2 + 12 + pan[1]]);
  }, [mode, zoom, rotation, pan]);

  const pathGenerator = useMemo(() => geoPath(projection), [projection]);

  // Pointer interaction handlers (drag to rotate 3D globe or pan 2D map)
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startRot: rotation,
      startPan: pan,
    };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (mode === 'globe') {
      const nextLon = dragRef.current.startRot[0] + dx * 0.35;
      const nextLat = Math.max(-70, Math.min(70, dragRef.current.startRot[1] - dy * 0.35));
      setRotation([nextLon, nextLat]);
    } else {
      setPan([dragRef.current.startPan[0] + dx, dragRef.current.startPan[1] + dy]);
    }
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const resetView = () => {
    setZoom(1);
    setPan([0, 0]);
    setRotation([-68, -22]);
    setAutoRotate(true);
  };

  // Visibility check for front hemisphere on 3D globe
  const centerGeo: [number, number] = [-rotation[0], -rotation[1]];
  const isPointVisible = (coords: [number, number]) => {
    if (mode === 'flat') return true;
    return geoDistance(coords, centerGeo) < Math.PI / 2 - 0.05;
  };

  const trafficTitle =
    windowKey === '1h'
      ? 'Traffic (last 60 minutes)'
      : windowKey === '24h'
        ? 'Traffic (last 24 hours)'
        : 'Traffic (last 14 days)';

  const totalSessionsInWindow = useMemo(
    () => new Set(filteredVisits.map((v) => v.sessionId)).size,
    [filteredVisits]
  );

  return (
    <div className="rounded-2xl bg-[#090B10] border border-[#1E2330] p-4 sm:p-5 text-slate-100 shadow-sm">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#191E2A]">
        <div className="flex items-center gap-2.5">
          <Globe className="w-4 h-4 text-[#818CF8]" />
          <h2 className="text-sm sm:text-base font-semibold tracking-tight text-white">
            Realtime Overview
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            · {mode === 'globe' ? '3D Interactive Globe' : '2D World Map'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Mode Switcher */}
          <div className="inline-flex rounded-lg bg-[#121621] border border-[#222838] p-0.5">
            <button
              type="button"
              onClick={() => {
                setMode('globe');
                setPan([0, 0]);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === 'globe' ? 'bg-[#4F46E5] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              3D Globe
            </button>
            <button
              type="button"
              onClick={() => setMode('flat')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === 'flat' ? 'bg-[#4F46E5] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              2D Map
            </button>
          </div>

          {/* Window Switcher */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#121621] border border-[#222838] px-2.5 py-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={windowKey}
              onChange={(e) => setWindowKey(e.target.value as TimeWindow)}
              className="bg-transparent text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="1h" className="bg-[#121621]">Last 1 hour</option>
              <option value="24h" className="bg-[#121621]">Last 24 hours</option>
              <option value="all" className="bg-[#121621]">All recorded</option>
            </select>
          </div>

          {onToggleAutoRefresh && (
            <button
              type="button"
              onClick={onToggleAutoRefresh}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                autoRefresh
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#121621] border-[#222838] text-slate-400 hover:text-white'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${autoRefresh ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              {autoRefresh ? 'Live 30s' : 'Paused'}
            </button>
          )}
        </div>
      </div>

      {/* Main Split Grid matching reference screenshot */}
      <div className="grid lg:grid-cols-12 gap-4">
        {/* LEFT: Map / 3D Globe Card */}
        <div className="lg:col-span-8 bg-[#0E1118] border border-[#1E2330] rounded-xl p-4 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Visitors & Businesses Worldwide
              </h3>
              <p className="text-xs text-slate-400">
                {mode === 'globe'
                  ? 'Drag to rotate 3D globe · Scroll or use +/- to zoom'
                  : 'Drag to pan map · Hover markers for country details'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#161B28] border border-[#252C3E] text-[11px] font-medium text-slate-200">
              <span className={`w-1.5 h-1.5 rounded-full ${activeSessionIds.size > 0 ? 'bg-[#6366F1]' : 'bg-slate-500'}`} />
              {activeSessionIds.size > 0 ? 'Active Now' : 'Firestore Live'}
            </div>
          </div>

          <div className="relative flex-1 rounded-xl bg-[#0A0C12] border border-[#1A1F2C] overflow-hidden min-h-[340px] sm:min-h-[410px]">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-full select-none cursor-grab active:cursor-grabbing touch-none"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={() => {
                onPointerUp();
                setHoveredMarker(null);
              }}
            >
              <defs>
                <radialGradient id="fabricosGlobeGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="68%" stopColor="#1E293B" stopOpacity="0.18" />
                  <stop offset="88%" stopColor="#4F46E5" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#0A0C12" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="fabricosSphereOcean" cx="42%" cy="38%" r="62%">
                  <stop offset="0%" stopColor="#171E2E" />
                  <stop offset="65%" stopColor="#0E121C" />
                  <stop offset="100%" stopColor="#07090F" />
                </radialGradient>
                <filter id="pinGlow" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* 3D Globe Ocean Sphere & Outer Halo */}
              {mode === 'globe' && (
                <>
                  <circle cx={width / 2} cy={height / 2} r={212 * zoom} fill="url(#fabricosGlobeGlow)" />
                  <circle
                    cx={width / 2}
                    cy={height / 2}
                    r={178 * zoom}
                    fill="url(#fabricosSphereOcean)"
                    stroke="#2A334A"
                    strokeWidth="1"
                  />
                </>
              )}

              {/* Subtle Graticule Lat/Lon Lines */}
              <path
                d={pathGenerator(graticuleGeo) || ''}
                fill="none"
                stroke="#222938"
                strokeWidth="0.55"
                opacity={mode === 'globe' ? 0.55 : 0.3}
              />

              {/* Real World Country Boundaries */}
              <g>
                {countriesGeo.features.map((feat, idx) => {
                  const id = String(feat.id ?? idx);
                  const isActiveCountry = highlightedIsoIds.has(id);
                  const isHovered = hoveredCountryId === id;
                  const d = pathGenerator(feat);
                  if (!d) return null;
                  return (
                    <path
                      key={id}
                      d={d}
                      fill={
                        isHovered
                          ? '#394256'
                          : isActiveCountry
                            ? '#30394D'
                            : '#242934'
                      }
                      stroke={isActiveCountry ? '#5A6785' : '#3C4354'}
                      strokeWidth={isActiveCountry ? 0.75 : 0.45}
                      onPointerEnter={() => setHoveredCountryId(id)}
                      onPointerLeave={() => setHoveredCountryId(null)}
                      style={{ transition: 'fill 160ms ease' }}
                    />
                  );
                })}
              </g>

              {/* Geodesic Arcs linking active countries to primary BD hub */}
              <g>
                {markers.map((m) => {
                  if (m.code === 'BD' || m.code === 'GLOBAL' || m.code === 'OTHER') return null;
                  const lineString = {
                    type: 'LineString' as const,
                    coordinates: [m.coords, HUB_COORDS],
                  };
                  const arcD = pathGenerator(lineString);
                  if (!arcD) return null;
                  return (
                    <path
                      key={`arc-${m.code}`}
                      d={arcD}
                      fill="none"
                      stroke="#6366F1"
                      strokeWidth="1.1"
                      strokeDasharray="3 4"
                      opacity="0.5"
                    />
                  );
                })}
              </g>

              {/* Glowing Numbered Visitor/Workspace Markers */}
              <g>
                {markers.map((m) => {
                  if (!isPointVisible(m.coords)) return null;
                  const pt = projection(m.coords);
                  if (!pt) return null;
                  const [x, y] = pt;
                  const r = Math.min(13, 8.5 + Math.log2(m.totalCount + 1) * 1.6);
                  const isActiveNow = m.activeSessions > 0;
                  return (
                    <g
                      key={m.code}
                      transform={`translate(${x}, ${y})`}
                      className="cursor-pointer"
                      onPointerEnter={(e) => {
                        const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                        if (!rect) return;
                        setHoveredMarker({
                          data: m,
                          x: ((x / width) * 100),
                          y: ((y / height) * 100),
                        });
                      }}
                      onPointerLeave={() => setHoveredMarker(null)}
                    >
                      {isActiveNow && (
                        <circle r={r + 8} fill="#6366F1" opacity="0.22">
                          <animate
                            attributeName="r"
                            from={String(r + 1)}
                            to={String(r + 14)}
                            dur="2.2s"
                            repeatCount="indefinite"
                          />
                          <animate
                            attributeName="opacity"
                            from="0.45"
                            to="0"
                            dur="2.2s"
                            repeatCount="indefinite"
                          />
                        </circle>
                      )}
                      <circle
                        r={r}
                        fill="#4F46E5"
                        stroke="#E0E7FF"
                        strokeWidth="1.5"
                        filter="url(#pinGlow)"
                      />
                      <text
                        textAnchor="middle"
                        dy="0.35em"
                        fill="#FFFFFF"
                        fontSize={m.totalCount >= 100 ? '7.5' : '9'}
                        fontWeight="700"
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {m.totalCount}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Hover Tooltip */}
            {hoveredMarker && (
              <div
                className="pointer-events-none absolute z-20 px-3 py-2 rounded-lg bg-[#141824]/95 border border-[#2C354C] shadow-xl text-xs min-w-[160px]"
                style={{
                  left: `${Math.min(72, Math.max(4, hoveredMarker.x + 2))}%`,
                  top: `${Math.min(74, Math.max(4, hoveredMarker.y - 10))}%`,
                }}
              >
                <div className="font-semibold text-white">
                  {hoveredMarker.data.name} <span className="text-slate-400 font-mono">({hoveredMarker.data.code})</span>
                </div>
                <div className="mt-1 space-y-0.5 text-[11px] font-mono text-slate-300">
                  <div>Active (5m): <strong className="text-indigo-300">{hoveredMarker.data.activeSessions}</strong></div>
                  <div>Visits: <strong>{hoveredMarker.data.visitCount}</strong></div>
                  <div>Workspaces: <strong>{hoveredMarker.data.tenantCount}</strong></div>
                  <div className="text-slate-400 truncate">Top: {hoveredMarker.data.topPath}</div>
                </div>
              </div>
            )}

            {/* Empty Overlay Note (honest when no records exist) */}
            {markers.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                <div className="px-4 py-2.5 rounded-lg bg-[#121622]/90 border border-[#242B3D] text-xs text-slate-300 text-center">
                  No visitor sessions or businesses recorded in this window yet.
                </div>
              </div>
            )}

            {/* Floating Map Controls (Bottom Right, matching screenshot) */}
            <div className="absolute right-3 bottom-3 flex flex-col gap-1.5 z-10">
              {mode === 'globe' && (
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  title={autoRotate ? 'Pause rotation' : 'Resume rotation'}
                  className="w-8 h-8 rounded-lg bg-[#161B28]/95 border border-[#283045] hover:bg-[#1F2638] text-slate-200 flex items-center justify-center transition-colors"
                >
                  {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.25).toFixed(2))))}
                title="Zoom in"
                className="w-8 h-8 rounded-lg bg-[#161B28]/95 border border-[#283045] hover:bg-[#1F2638] text-slate-200 flex items-center justify-center transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))))}
                title="Zoom out"
                className="w-8 h-8 rounded-lg bg-[#161B28]/95 border border-[#283045] hover:bg-[#1F2638] text-slate-200 flex items-center justify-center transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetView}
                title="Reset view"
                className="w-8 h-8 rounded-lg bg-[#161B28]/95 border border-[#283045] hover:bg-[#1F2638] text-slate-200 flex items-center justify-center transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card Footer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div>
              <strong className="font-mono text-white">{activeSessionIds.size}</strong> active right now ·{' '}
              <strong className="font-mono text-slate-200">{totalSessionsInWindow}</strong> sessions in view ·{' '}
              <strong className="font-mono text-slate-200">{markers.length}</strong> regions
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6366F1]" />
              Real Firestore records (zero simulated pins)
            </div>
          </div>
        </div>

        {/* RIGHT: Stats Rail (matching screenshot) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Realtime Stats Card */}
          <div className="bg-[#0E1118] border border-[#1E2330] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Realtime Stats</h3>
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-400">
                  <Users className="w-3.5 h-3.5" />
                  Visitors Online (5m)
                </span>
                <span className="text-xl font-bold font-mono tabular-nums text-white">
                  {activeSessionIds.size}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-400">
                  <Activity className="w-3.5 h-3.5" />
                  Events ({windowKey})
                </span>
                <span className="text-xl font-bold font-mono tabular-nums text-white">
                  {filteredVisits.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-400">
                  <Globe className="w-3.5 h-3.5" />
                  Top Country
                </span>
                <span className="text-sm font-semibold text-white">{topCountry}</span>
              </div>
            </div>
          </div>

          {/* Traffic Mini Area Chart */}
          <div className="bg-[#0E1118] border border-[#1E2330] rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-3">{trafficTitle}</h3>
            <div className="h-[140px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trafficChartData} margin={{ top: 6, right: 4, left: -28, bottom: 0 }}>
                  <defs>
                    <linearGradient id="rtTrafficFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366F1" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#6366F1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141824',
                      border: '1px solid #2C354C',
                      borderRadius: '8px',
                      fontSize: '11px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="events"
                    name="Events"
                    stroke="#818CF8"
                    strokeWidth={2.2}
                    fill="url(#rtTrafficFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top Pages Right Now */}
          <div className="bg-[#0E1118] border border-[#1E2330] rounded-xl p-5 flex-1">
            <h3 className="text-sm font-semibold text-white mb-3">Top pages right now</h3>
            <div className="space-y-3 text-xs">
              {topPages.map((pg) => (
                <div key={pg.path} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-slate-100 truncate">{pg.path}</div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <span className="px-1.5 py-0.5 rounded bg-[#181E2D] border border-[#252D42] capitalize text-slate-300">
                        {pg.label}
                      </span>
                      <span className="truncate">{pg.country}</span>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-sm text-white shrink-0">
                    {pg.count}
                  </span>
                </div>
              ))}
              {topPages.length === 0 && (
                <div className="text-slate-500 py-4 text-center">
                  No page activity in this window.
                  {windowKey !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setWindowKey('all')}
                      className="block mx-auto mt-2 text-indigo-400 hover:underline"
                    >
                      Show all recorded
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
