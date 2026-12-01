"use client";
// Carte du secteur : ventes DVF du secteur et quartier dessiné (clic sur la carte pour poser les sommets).
import { MapContainer, TileLayer, Polygon, CircleMarker, Tooltip, useMapEvents } from "react-leaflet";
import { eur, m2 } from "@/lib/format";

interface Point { lon: number | null; lat: number | null; prixM2: number; prix: number; surface: number; type: string; date: string }

function Clics({ actif, ajouter }: { actif: boolean; ajouter: (p: [number, number]) => void }) {
  useMapEvents({ click: (e) => { if (actif) ajouter([Math.round(e.latlng.lng * 1e6) / 1e6, Math.round(e.latlng.lat * 1e6) / 1e6]); } });
  return null;
}

export default function CarteSecteur({ centre, polygone, dessin, ajouter, points }: {
  centre: { lon: number; lat: number };
  polygone: [number, number][];
  dessin: boolean;
  ajouter: (p: [number, number]) => void;
  points?: Point[];
}) {
  return (
    <div className="carte-map" style={{ cursor: dessin ? "crosshair" : undefined }}>
      <MapContainer key={`${centre.lon},${centre.lat}`} center={[centre.lat, centre.lon]} zoom={14} maxZoom={19} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
        <TileLayer attribution="© OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
        <Clics actif={dessin} ajouter={ajouter} />
        {points?.map((v, i) =>
          v.lat != null && v.lon != null ? (
            <CircleMarker key={i} center={[v.lat, v.lon]} radius={4} pathOptions={{ color: "#9a9a9a", fillColor: "#9a9a9a", weight: 1, fillOpacity: 0.7 }}>
              <Tooltip>{v.type} · {v.surface} m² · {eur(v.prix)} · {m2(v.prixM2)} · {v.date.slice(0, 7)}</Tooltip>
            </CircleMarker>
          ) : null,
        )}
        {polygone.length >= 2 && <Polygon positions={polygone.map(([lon, lat]) => [lat, lon])} pathOptions={{ color: "#8f9297", weight: 2.5, fillColor: "#8f9297", fillOpacity: 0.15 }} />}
        {polygone.map(([lon, lat], i) => <CircleMarker key={`s${i}`} center={[lat, lon]} radius={5} pathOptions={{ color: "#8f9297", fillColor: "#1c1c1e", weight: 2, fillOpacity: 1 }} />)}
      </MapContainer>
    </div>
  );
}
