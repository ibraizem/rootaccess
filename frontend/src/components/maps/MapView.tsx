/**
 * MapView — composant Leaflet isolé pour pouvoir être lazy-loadé.
 *
 * Pourquoi un fichier séparé :
 *   - Leaflet touche à `window` et utilise des images marker (URL absolues
 *     qui plantent en Vite sans config) → on isole ces imports.
 *   - `React.lazy(() => import('./MapView'))` retarde leur évaluation au
 *     runtime client (SSR-safe) ET met le code dans le chunk `vendor-leaflet`.
 *
 * Fonctionnalités :
 *   - OpenStreetMap tiles (gratuit, sans clé API).
 *   - Markers cliquables avec Popup (title + rating + lien Maps).
 *   - Auto fitBounds pour englober tous les POIs.
 *   - Highlight visuel sync avec hoveredIdx (taille marker +50%, glow).
 */

import { useEffect, useMemo, useRef } from 'react';
import {
    MapContainer, TileLayer, Popup, useMap, CircleMarker,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// ── Fix Leaflet default icon paths (Vite ne résout pas les images par défaut) ──
// On utilise un CircleMarker custom à la place, mais on garde ce fix au cas où
// quelqu'un ajoute des markers natifs.
type LeafletDefaultIconWithGetUrl = typeof L.Icon.Default.prototype & { _getIconUrl?: unknown };
delete (L.Icon.Default.prototype as LeafletDefaultIconWithGetUrl)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl:       'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl:     'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface Poi {
    title: string;
    category?: string;
    address?: string;
    rating?: number;
    review_count?: number;
    lat?: number;
    lng?: number;
    google_url: string;
}

/// Composant interne : appelle map.fitBounds quand les POIs changent.
function FitBoundsOnPois({ pois }: { pois: Poi[] }) {
    const map = useMap();
    useEffect(() => {
        const withCoords = pois.filter((p) => p.lat != null && p.lng != null);
        if (withCoords.length === 0) return;
        const bounds = L.latLngBounds(
            withCoords.map((p) => [p.lat!, p.lng!] as [number, number])
        );
        if (withCoords.length === 1) {
            map.setView(bounds.getCenter(), 14);
        } else {
            map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
        }
    }, [pois, map]);
    return null;
}

export default function MapView({ pois, hoveredIdx, onMarkerClick }: {
    pois: Poi[];
    hoveredIdx: number | null;
    onMarkerClick?: (idx: number) => void;
}) {
    const ref = useRef<L.Map | null>(null);
    const withCoords = useMemo(
        () => pois
            .map((p, i) => ({ poi: p, idx: i }))
            .filter((x) => x.poi.lat != null && x.poi.lng != null),
        [pois]
    );

    // Centre par défaut : Paris si rien à afficher.
    const initialCenter: [number, number] = withCoords.length > 0
        ? [withCoords[0].poi.lat!, withCoords[0].poi.lng!]
        : [48.8566, 2.3522];

    return (
        <MapContainer
            ref={ref}
            center={initialCenter}
            zoom={13}
            scrollWheelZoom
            style={{ width: '100%', height: '100%' }}
            attributionControl
        >
            <TileLayer
                attribution='© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitBoundsOnPois pois={pois} />

            {withCoords.map(({ poi, idx }) => {
                const isHi = hoveredIdx === idx;
                return (
                    <CircleMarker
                        key={`${idx}-${poi.title}`}
                        center={[poi.lat!, poi.lng!]}
                        radius={isHi ? 11 : 7}
                        pathOptions={{
                            color: isHi ? '#ff9d00' : '#d6ff3a',
                            fillColor: isHi ? '#ff9d00' : '#d6ff3a',
                            fillOpacity: isHi ? 0.95 : 0.75,
                            weight: isHi ? 3 : 2,
                        }}
                        eventHandlers={{
                            click: () => onMarkerClick?.(idx),
                        }}
                    >
                        <Popup>
                            <div style={{ fontFamily: 'Geist, sans-serif', minWidth: 180 }}>
                                <strong style={{ fontSize: 13 }}>{poi.title}</strong>
                                {poi.category && (
                                    <div style={{ fontSize: 11, color: '#6a6a78', marginTop: 2 }}>
                                        {poi.category}
                                    </div>
                                )}
                                {poi.rating != null && (
                                    <div style={{ fontSize: 12, color: '#c2410c', marginTop: 4 }}>
                                        ⭐ {poi.rating.toFixed(1)}
                                        {poi.review_count != null && (
                                            <span style={{ color: '#6a6a78' }}>
                                                {' · '}{poi.review_count} reviews
                                            </span>
                                        )}
                                    </div>
                                )}
                                {poi.address && (
                                    <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                                        {poi.address}
                                    </div>
                                )}
                                <a
                                    href={poi.google_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                        display: 'inline-block', marginTop: 6,
                                        fontSize: 11, color: '#2563eb',
                                        textDecoration: 'none',
                                    }}
                                >
                                    Open in Google Maps →
                                </a>
                            </div>
                        </Popup>
                    </CircleMarker>
                );
            })}
        </MapContainer>
    );
}
