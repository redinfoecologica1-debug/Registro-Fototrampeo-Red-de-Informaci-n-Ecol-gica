import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Maximize2, Layers, MapPin } from 'lucide-react';
import type {
  DatasetKey,
  HabitatGroup,
  KmlBoundary,
  SpeciesSummary,
  StationSummary,
} from '../types/wildlife';

interface GeoportalTabProps {
  kml: KmlBoundary;
  stations: StationSummary[];
  speciesCatalog: SpeciesSummary[];
  includeHumans: boolean;
}

type BasemapKey = 'satelite' | 'claro' | 'topo';

const BASEMAPS: Record<BasemapKey, { label: string; url: string; attribution: string; maxZoom: number }> = {
  satelite: {
    label: 'Satélite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
  },
  claro: {
    label: 'Mapa base',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19,
  },
  topo: {
    label: 'Topográfico',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; OpenTopoMap',
    maxZoom: 17,
  },
};

const MARKER_GLYPH: Record<DatasetKey, string> = {
  humeda: 'H',
  seca: 'S',
  dosel: 'D',
};

const LAYER_COLORS: Record<DatasetKey, string> = {
  humeda: '#1B5E42',
  seca: '#B8731E',
  dosel: '#2E5A68',
};

export function GeoportalTab({ kml, stations, speciesCatalog, includeHumans }: GeoportalTabProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const polygonRef = useRef<L.Polygon | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markersMapRef = useRef<Record<string, L.Marker>>({});

  const [basemap, setBasemap] = useState<BasemapKey>('satelite');
  const [showBoundary, setShowBoundary] = useState(true);
  const [visibleLayers, setVisibleLayers] = useState<Record<DatasetKey, boolean>>({
    humeda: true,
    seca: true,
    dosel: true,
  });
  const [habitatFilter, setHabitatFilter] = useState<'Todos' | HabitatGroup>('Todos');
  const [selectedStationId, setSelectedStationId] = useState<string>(
    () => stations.find((s) => s.key === 'seca' && s.estacion === 'CHA6')?.id ?? stations[0]?.id ?? ''
  );

  // Detect station codes that appear in both wet and dry campaigns so markers don't completely overlap
  const sharedCodes = useMemo(() => {
    const wet = new Set(stations.filter((s) => s.key === 'humeda').map((s) => s.estacion));
    const dry = new Set(stations.filter((s) => s.key === 'seca').map((s) => s.estacion));
    return new Set([...wet].filter((code) => dry.has(code)));
  }, [stations]);

  const layerCounts = useMemo(
    () => ({
      humeda: stations.filter((s) => s.key === 'humeda').length,
      seca: stations.filter((s) => s.key === 'seca').length,
      dosel: stations.filter((s) => s.key === 'dosel').length,
    }),
    [stations]
  );

  const visibleStations = useMemo(
    () =>
      stations.filter((s) => {
        if (!visibleLayers[s.key]) return false;
        if (habitatFilter !== 'Todos' && s.habitat !== habitatFilter) return false;
        return true;
      }),
    [stations, visibleLayers, habitatFilter]
  );

  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId) ?? stations[0],
    [stations, selectedStationId]
  );

  const speciesLookup = useMemo(() => {
    const map = new Map<string, SpeciesSummary>();
    for (const sp of speciesCatalog) map.set(sp.cientifico, sp);
    return map;
  }, [speciesCatalog]);

  const selectedSpecies = useMemo(() => {
    if (!selectedStation) return [];
    return Object.entries(selectedStation.speciesCounts)
      .map(([sci, count]) => ({
        sci,
        count,
        meta: speciesLookup.get(sci),
      }))
      .filter((item) => {
        if (!includeHumans && (item.meta?.isHuman || item.meta?.isDomestic)) return false;
        return true;
      })
      .sort((a, b) => b.count - a.count || a.sci.localeCompare(b.sci));
  }, [selectedStation, speciesLookup, includeHumans]);

  // Compute slightly offset coordinates when both Húmeda and Seca share the same station code
  const getDisplayCoords = (st: StationSummary): [number, number] => {
    const bothVisible = visibleLayers.humeda && visibleLayers.seca;
    if (bothVisible && sharedCodes.has(st.estacion)) {
      const offsetLon = st.key === 'humeda' ? -0.00018 : st.key === 'seca' ? 0.00018 : 0;
      return [st.lat, st.lon + offsetLon];
    }
    return [st.lat, st.lon];
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: true,
      center: [-17.781, -63.065],
      zoom: 14,
    });
    mapRef.current = map;

    const bm = BASEMAPS.satelite;
    tileLayerRef.current = L.tileLayer(bm.url, {
      attribution: bm.attribution,
      maxZoom: bm.maxZoom,
    }).addTo(map);

    if (kml.coordinates.length > 0) {
      const poly = L.polygon(kml.coordinates, {
        color: '#D49A3A',
        weight: 2.5,
        fillColor: '#D49A3A',
        fillOpacity: 0.14,
      }).addTo(map);
      poly.bindTooltip(
        `<div style="font-family:'IBM Plex Sans',sans-serif;font-size:12px;"><strong>${kml.name}</strong><br/>Área: ${kml.areaHa.toFixed(2).replace('.', ',')} ha (${kml.sourceCrs})</div>`,
        { sticky: true }
      );
      polygonRef.current = poly;
      map.fitBounds(poly.getBounds(), { padding: [26, 26] });
    }

    markersLayerRef.current = L.layerGroup().addTo(map);

    const timer = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      markersMapRef.current = {};
    };
  }, [kml]);

  // Swap basemap tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) map.removeLayer(tileLayerRef.current);
    const bm = BASEMAPS[basemap];
    tileLayerRef.current = L.tileLayer(bm.url, {
      attribution: bm.attribution,
      maxZoom: bm.maxZoom,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [basemap]);

  // Toggle boundary polygon
  useEffect(() => {
    const map = mapRef.current;
    const poly = polygonRef.current;
    if (!map || !poly) return;
    if (showBoundary && !map.hasLayer(poly)) poly.addTo(map);
    if (!showBoundary && map.hasLayer(poly)) map.removeLayer(poly);
  }, [showBoundary]);

  // Re-render markers whenever visibility, habitat filter, or selected station changes
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();
    markersMapRef.current = {};

    visibleStations.forEach((st) => {
      const [lat, lon] = getDisplayCoords(st);
      const isSelected = st.id === selectedStationId;
      const size = isSelected ? 32 : 26;
      const radius = st.key === 'dosel' ? '5px' : '9999px';
      const border = isSelected ? '3px solid #2B170A' : '2px solid #FFFFFF';

      const icon = L.divIcon({
        className: 'custom-station-marker',
        html: `<div style="
          width: ${size}px;
          height: ${size}px;
          border-radius: ${radius};
          background: ${st.color};
          color: #FFFFFF;
          border: ${border};
          box-shadow: 0 3px 10px rgba(43,23,10,0.38);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'IBM Plex Mono', monospace;
          font-size: ${isSelected ? 12 : 10}px;
          font-weight: 600;
          cursor: pointer;
        ">${MARKER_GLYPH[st.key]}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([lat, lon], {
        icon,
        zIndexOffset: isSelected ? 1000 : st.key === 'dosel' ? 200 : 0,
      });

      marker.bindTooltip(`${st.estacion} (${st.shortLabel})`, {
        direction: 'top',
        offset: [0, -size / 2],
      });

      marker.bindPopup(
        `<div style="min-width:195px;font-family:'IBM Plex Sans',sans-serif;">
          <div style="font-size:11px;color:#7A5C43;font-family:'IBM Plex Mono',monospace;">${st.habitat} · ${st.shortLabel}</div>
          <div style="font-size:15px;font-weight:600;margin-top:2px;color:#2B170A;">Estación ${st.estacion}</div>
          <div style="font-size:11px;color:#5C3B22;margin-top:6px;line-height:1.55;font-family:'IBM Plex Mono',monospace;">
            Lat: ${st.lat.toFixed(6)}<br/>
            Lon: ${st.lon.toFixed(6)}<br/>
            ${st.elevacion ? `Elev.: ${st.elevacion} msnm<br/>` : ''}
            Esfuerzo: ${st.trapDays.toFixed(1).replace('.', ',')} días<br/>
            Evaluables: ${st.evaluableVideos}<br/>
            Taxones: ${st.speciesList.length}
          </div>
          ${st.coordsCorrected ? `<div style="font-size:10px;color:#8B4A1E;margin-top:4px;">Coordenadas corregidas (estaban invertidas).</div>` : ''}
        </div>`
      );

      marker.on('click', () => {
        setSelectedStationId(st.id);
      });

      marker.addTo(group);
      markersMapRef.current[st.id] = marker;
    });
  }, [visibleStations, visibleLayers, selectedStationId, sharedCodes]);

  const focusStation = (st: StationSummary) => {
    setSelectedStationId(st.id);
    if (!visibleLayers[st.key]) {
      setVisibleLayers((prev) => ({ ...prev, [st.key]: true }));
    }
    const map = mapRef.current;
    if (!map) return;
    map.flyTo([st.lat, st.lon], 16, { duration: 0.55 });
    window.setTimeout(() => {
      markersMapRef.current[st.id]?.openPopup();
    }, 350);
  };

  const fitAll = () => {
    const map = mapRef.current;
    const poly = polygonRef.current;
    if (!map || !poly) return;
    map.fitBounds(poly.getBounds(), { padding: [26, 26] });
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-5 border-b border-border-hairline">
        <div className="max-w-3xl">
          <p className="text-xs font-mono text-ink-muted mb-1.5">
            Capa KML: {kml.sourceLayer} · Proyección {kml.sourceCrs} · {kml.areaHa.toFixed(2).replace('.', ',')} ha
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-rie-espresso">
            Geoportal del Jardín Botánico
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Distribución espacial de las {stations.length} instalaciones de fototrampeo: {layerCounts.humeda} estaciones en época húmeda, {layerCounts.seca} en época seca y 1 estación de dosel (BOT5).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-md" role="group" aria-label="Mapa base">
            {(['satelite', 'claro', 'topo'] as BasemapKey[]).map((key) => (
              <button
                key={key}
                onClick={() => setBasemap(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  basemap === key
                    ? 'bg-surface text-rie-espresso shadow-sm font-semibold'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {BASEMAPS[key].label}
              </button>
            ))}
          </div>
          <button
            onClick={fitAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-border-hairline bg-surface rounded-md text-rie-espresso hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            Encuadrar límite
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left control column */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Layer toggles */}
          <div className="bg-surface border border-border-hairline rounded-md p-5">
            <div className="flex items-center gap-2 mb-4">
              <Layers className="w-4 h-4 text-rie-bark" aria-hidden="true" />
              <h2 className="font-display text-sm font-semibold text-rie-espresso">Capas del mapa</h2>
            </div>

            <div className="space-y-3 text-sm">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="flex items-center gap-2.5 text-ink-primary">
                  <input
                    type="checkbox"
                    checked={showBoundary}
                    onChange={(e) => setShowBoundary(e.target.checked)}
                    className="accent-rie-amber w-4 h-4"
                  />
                  <span
                    className="w-4 h-3 border-2 border-rie-gold bg-rie-gold/20 inline-block rounded-[2px]"
                    aria-hidden="true"
                  />
                  Límite Jardín Botánico
                </span>
                <span className="text-xs font-mono text-ink-muted tabular-nums">
                  {kml.areaHa.toFixed(1).replace('.', ',')} ha
                </span>
              </label>

              {(['humeda', 'seca', 'dosel'] as DatasetKey[]).map((key) => {
                const label =
                  key === 'humeda'
                    ? 'Época Húmeda'
                    : key === 'seca'
                    ? 'Época Seca'
                    : 'Dosel (BOT5)';
                return (
                  <label key={key} className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="flex items-center gap-2.5 text-ink-primary">
                      <input
                        type="checkbox"
                        checked={visibleLayers[key]}
                        onChange={(e) =>
                          setVisibleLayers((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-rie-espresso w-4 h-4"
                      />
                      <span
                        className="w-5 h-5 text-[10px] font-mono font-semibold text-white inline-flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: LAYER_COLORS[key],
                          borderRadius: key === 'dosel' ? 4 : 9999,
                        }}
                        aria-hidden="true"
                      >
                        {MARKER_GLYPH[key]}
                      </span>
                      {label}
                    </span>
                    <span className="text-xs font-mono text-ink-muted tabular-nums">
                      {layerCounts[key]} est.
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="mt-4 pt-4 border-t border-border-hairline">
              <div className="text-xs font-medium text-ink-muted mb-2">Filtrar por ambiente</div>
              <div className="flex flex-wrap gap-1.5">
                {(['Todos', 'Chaqueño', 'Chiquitano', 'Río', 'Dosel'] as const).map((hab) => (
                  <button
                    key={hab}
                    onClick={() => setHabitatFilter(hab)}
                    className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                      habitatFilter === hab
                        ? 'bg-rie-espresso text-white border-rie-espresso'
                        : 'bg-canvas text-ink-secondary border-border-hairline hover:text-ink-primary'
                    }`}
                  >
                    {hab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Scrollable station list */}
          <div className="bg-surface border border-border-hairline rounded-md p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-rie-bark" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold text-rie-espresso">Estaciones visibles</h2>
              </div>
              <span className="text-xs font-mono text-ink-muted tabular-nums">
                {visibleStations.length} / {stations.length}
              </span>
            </div>

            <div className="max-h-[340px] overflow-y-auto pr-1 divide-y divide-border-hairline">
              {visibleStations.map((st) => {
                const isSelected = st.id === selectedStationId;
                return (
                  <button
                    key={st.id}
                    onClick={() => focusStation(st)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-md transition-colors cursor-pointer ${
                      isSelected ? 'bg-surface-subtle' : 'hover:bg-surface-subtle/50'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-sm text-ink-primary flex items-center gap-2">
                        <span
                          className="w-2 h-2 shrink-0"
                          style={{
                            backgroundColor: st.color,
                            borderRadius: st.key === 'dosel' ? 2 : 9999,
                          }}
                          aria-hidden="true"
                        />
                        {st.estacion}
                        <span className="text-xs font-normal text-ink-muted">{st.shortLabel}</span>
                      </span>
                      <span className="text-xs font-mono tabular-nums text-ink-muted">
                        {st.trapDays.toFixed(1).replace('.', ',')} d
                      </span>
                    </div>
                    <div className="mt-0.5 pl-4 text-[11px] font-mono tabular-nums text-ink-muted">
                      {st.habitat} · {st.speciesList.length} tax.
                      {st.coordsCorrected ? ' · coord. corregida' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Map stage */}
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-surface border border-border-hairline rounded-md overflow-hidden">
            <div
              ref={mapContainerRef}
              className="w-full h-[460px] lg:h-[520px]"
              aria-label="Mapa interactivo del Jardín Botánico Municipal y estaciones de cámaras trampa"
            />
            <div className="px-4 py-2.5 border-t border-border-hairline bg-surface flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
                <span>H = Húmeda ({layerCounts.humeda})</span>
                <span>S = Seca ({layerCounts.seca})</span>
                <span>D = Dosel ({layerCounts.dosel})</span>
              </div>
              <span className="font-mono tabular-nums">
                {sharedCodes.size} estaciones compartidas (desplazamiento visual ligero)
              </span>
            </div>
          </div>

          {/* Selected station detail drawer */}
          {selectedStation && (
            <div className="bg-surface border border-border-hairline rounded-md p-5">
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-4 border-b border-border-hairline">
                <div>
                  <p className="text-xs font-mono text-ink-muted">
                    {selectedStation.habitat} · {selectedStation.stratum} · {selectedStation.dateStart} — {selectedStation.dateEnd}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-rie-espresso mt-0.5">
                    Estación {selectedStation.estacion} ({selectedStation.shortLabel})
                  </h3>
                </div>
                <div className="text-xs font-mono tabular-nums text-ink-secondary">
                  {selectedStation.lat.toFixed(6)}, {selectedStation.lon.toFixed(6)}
                  {selectedStation.elevacion ? ` · ${selectedStation.elevacion} msnm` : ''}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-border-hairline text-xs">
                <div>
                  <div className="text-ink-muted">Días-trampa</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-rie-espresso">
                    {selectedStation.trapDays.toFixed(1).replace('.', ',')}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Videos evaluables</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-rie-espresso">
                    {selectedStation.evaluableVideos}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Con fauna</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-rie-espresso">
                    {selectedStation.faunaVideos}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Taxones detectados</div>
                  <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-rie-espresso">
                    {selectedSpecies.length}
                  </div>
                </div>
              </div>

              {selectedStation.coordsCorrected && (
                <p className="mt-3 text-xs text-rie-bark leading-relaxed">
                  Nota espacial: las coordenadas de {selectedStation.estacion} en época húmeda estaban invertidas en el CSV original y fueron normalizadas automáticamente.
                </p>
              )}

              {selectedStation.timestampWarning && (
                <p className="mt-2 text-xs text-rie-amber leading-relaxed">
                  Nota de registro: {selectedStation.timestampWarning}
                </p>
              )}

              <div className="mt-4">
                <div className="text-xs font-medium text-ink-muted mb-2">
                  Especies registradas en {selectedStation.estacion} ({selectedStation.shortLabel})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                  {selectedSpecies.length === 0 ? (
                    <span className="text-ink-muted">Sin registros bajo el filtro actual.</span>
                  ) : (
                    selectedSpecies.map((item) => (
                      <div
                        key={item.sci}
                        className="flex items-baseline justify-between gap-2 py-1 border-b border-border-hairline/60"
                      >
                        <span className="truncate">
                          <span className="italic text-ink-primary font-medium">
                            {item.sci.charAt(0) + item.sci.slice(1).toLowerCase()}
                          </span>
                          <span className="text-ink-muted">
                            {' '}· {item.meta?.comun ?? item.sci}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-ink-secondary shrink-0">
                          {item.count} reg.
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
