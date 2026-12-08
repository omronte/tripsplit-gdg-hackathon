"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import * as React from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { StopView } from "@/server/trip-data";

type Located = StopView & { lat: number; lng: number };

function pin(n: number, kind: "start" | "end" | "mid") {
  const bg =
    kind === "start"
      ? "var(--pop-mint)"
      : kind === "end"
        ? "var(--tangerine)"
        : "var(--pop-yellow)";
  return L.divIcon({
    className: "",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:999px;border:2px solid #23372f;background:${bg};box-shadow:0 5px 12px rgba(71,54,35,.18);font:800 13px var(--font-dm-sans),system-ui;color:#23372f">${n}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  React.useEffect(() => {
    if (points.length === 1) map.setView(points[0], 9);
    else if (points.length > 1)
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 11 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export default function RouteMapInner({ stops }: { stops: StopView[] }) {
  const located = stops
    .map((s, i) => ({ s, i }))
    .filter((x): x is { s: Located; i: number } => x.s.lat != null && x.s.lng != null);
  const points = located.map(({ s }) => [s.lat, s.lng] as [number, number]);
  const [tilesFailed, setTilesFailed] = React.useState(false);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={points[0] ?? [22.5, 78.9]}
        zoom={points.length ? 7 : 4}
        scrollWheelZoom={false}
        className="h-full w-full bg-[#f3ead8]"
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          eventHandlers={{ tileerror: () => setTilesFailed(true) }}
        />
        <FitBounds points={points} />
        {points.length > 1 && (
          <Polyline
            positions={points}
            pathOptions={{ color: "#111", weight: 3, dashArray: "8 8", opacity: 0.85 }}
          />
        )}
        {located.map(({ s, i }) => (
          <Marker
            key={`${s.id}:${s.name}`} // title/alt are fixed when Leaflet creates the marker
            position={[s.lat, s.lng]}
            icon={pin(i + 1, i === 0 ? "start" : i === stops.length - 1 ? "end" : "mid")}
            title={s.name}
            alt={`Stop ${i + 1}: ${s.name}`}
          >
            <Tooltip direction="top" offset={[0, -14]}>
              <span style={{ fontWeight: 800 }}>{s.name}</span>
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
      {tilesFailed && (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-[500] rounded-xl border-2 border-ink bg-paper px-3 py-2 text-xs font-bold">
          Map tiles couldn&apos;t load — pins and route are still shown.
        </div>
      )}
    </div>
  );
}
