import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Search, X } from 'lucide-react';

export interface PickedCoords {
  lat: number;
  lng: number;
}

interface LocationPickerProps {
  label?: string;
  initialQuery?: string;
  value: PickedCoords | null;
  onChange: (coords: PickedCoords | null) => void;
}

// Default map center (Mumbai) used ONLY as an initial viewport, never saved as coordinates.
const DEFAULT_VIEW: [number, number] = [19.076, 72.8777];

export const LocationPicker: React.FC<LocationPickerProps> = ({
  label = 'Pin Exact Location (Optional for accurate ETA)',
  initialQuery = '',
  value,
  onChange,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  const [query, setQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: value ? [value.lat, value.lng] : DEFAULT_VIEW,
      zoom: value ? 15 : 11,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onChange({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
      setStatusMsg('Exact pin set manually.');
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (value) {
      if (markerRef.current) {
        markerRef.current.setLatLng([value.lat, value.lng]);
      } else {
        markerRef.current = L.circleMarker([value.lat, value.lng], {
          radius: 9,
          color: '#141715',
          weight: 2,
          fillColor: '#C65D32',
          fillOpacity: 0.95,
        }).addTo(map);
      }
      map.setView([value.lat, value.lng], Math.max(map.getZoom(), 15));
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
  }, [value]);

  const handleSearch = async () => {
    const q = (query || initialQuery).trim();
    if (q.length < 3) {
      setStatusMsg('Enter a landmark or address to search.');
      return;
    }
    setSearching(true);
    setStatusMsg(null);
    try {
      const fullQ = q.toLowerCase().includes('india') ? q : `${q}, India`;
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(fullQ)}`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (!res.ok) {
        setStatusMsg(`Search unavailable (HTTP ${res.status}). Click the map to drop a pin manually.`);
        return;
      }
      const rows = await res.json();
      const first = rows?.[0];
      const lat = Number(first?.lat);
      const lng = Number(first?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setStatusMsg('Location not found. Try a simpler landmark or click the map to pin manually.');
        return;
      }
      onChange({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      setStatusMsg(`Pinned: ${String(first.display_name || q).slice(0, 70)}`);
    } catch {
      setStatusMsg('Search failed. Click the map to drop a pin manually.');
    } finally {
      setSearching(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStatusMsg('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setStatusMsg('Pinned using your browser location.');
        setLocating(false);
      },
      () => {
        setStatusMsg('Location permission denied. Search or click the map to pin manually.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#E8DFD2] dark:border-neutral-700 bg-[#FBF8F3]/60 dark:bg-[#1E1E1E] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#20251F] dark:text-[#FBF8F3] flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#C65D32]" /> {label}
        </span>
        {value ? (
          <div className="flex items-center gap-2 text-[11px] font-mono text-[#C65D32] font-semibold">
            <span>{value.lat.toFixed(5)}, {value.lng.toFixed(5)}</span>
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setStatusMsg(null);
              }}
              aria-label="Clear pinned location"
              className="p-0.5 rounded hover:bg-[#E8DFD2] dark:hover:bg-neutral-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-[#5A645B] dark:text-neutral-400">Not pinned (approximate ETA only)</span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search landmark or address (e.g. Phoenix Marketcity, Kurla)"
          className="input-field !py-1.5 !text-xs flex-1 min-w-[180px]"
        />
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="btn-secondary !py-1.5 !px-3 !text-xs"
        >
          <Search className="w-3.5 h-3.5" /> {searching ? 'Searching…' : 'Search'}
        </button>
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="btn-outline !py-1.5 !px-3 !text-xs"
        >
          <LocateFixed className="w-3.5 h-3.5" /> {locating ? 'Locating…' : 'Use My Location'}
        </button>
      </div>

      <div
        ref={mapElRef}
        className="h-44 w-full rounded-xl overflow-hidden border border-[#D8CCBC] dark:border-neutral-700 z-0"
      />

      {statusMsg && (
        <p className="text-[11px] font-medium text-[#1F2421] dark:text-neutral-300">{statusMsg}</p>
      )}
    </div>
  );
};
