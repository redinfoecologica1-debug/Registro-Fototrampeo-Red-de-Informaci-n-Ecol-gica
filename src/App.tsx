/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { Download, AlertCircle } from 'lucide-react';
import type { EventFilterMode, LoadedPortalData } from './types/wildlife';
import { LOGOS, loadPortalData } from './utils/dataLoader';
import { exportCleanedCsv } from './utils/ecology';
import { OverviewTab } from './components/OverviewTab';
import { GeoportalTab } from './components/GeoportalTab';
import { DiversityTab } from './components/DiversityTab';
import { ActivityTab } from './components/ActivityTab';
import { MediaGalleryTab } from './components/MediaGalleryTab';
import { StationEffectivenessTab } from './components/StationEffectivenessTab';
import { ConservationTab } from './components/ConservationTab';

type TabKey = 'inicio' | 'geoportal' | 'efectividad' | 'diversidad' | 'conservacion' | 'actividad' | 'galeria';

const NAV_ITEMS: { key: TabKey; label: string }[] = [
  { key: 'inicio', label: 'Inicio' },
  { key: 'geoportal', label: 'Geoportal' },
  { key: 'efectividad', label: 'Efectividad' },
  { key: 'diversidad', label: 'Diversidad' },
  { key: 'conservacion', label: 'Conservación' },
  { key: 'actividad', label: 'Actividad' },
  { key: 'galeria', label: 'Galería' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('inicio');
  const [data, setData] = useState<LoadedPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeHumans, setIncludeHumans] = useState(false);
  const [eventMode, setEventMode] = useState<EventFilterMode>('raw');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await loadPortalData();
      setData(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado al cargar los datos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  const uniqueStations = data ? new Set(data.stations.map((s) => s.estacion)).size : 0;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink-primary">
      {/* Top Bar — 3 clean zones with dual institutional logos */}
      <header className="sticky top-0 z-30 bg-surface border-b border-border-hairline">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Dual logo lockup + brand wordmark */}
          <button
            onClick={() => setActiveTab('inicio')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer group"
            aria-label="Ir a Inicio"
          >
            <img
              src={LOGOS.jardinBotanico}
              alt="Logo Jardín Botánico Municipal Santa Cruz"
              className="w-11 h-11 rounded-md object-cover border border-border-hairline shrink-0"
            />
            <img
              src={LOGOS.rie}
              alt="Logo Red de Información Ecológica"
              className="w-11 h-11 rounded-full object-contain bg-[#ECF4F2]/95 p-0.5 shrink-0"
            />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-rie-espresso whitespace-nowrap group-hover:text-rie-bark transition-colors">
              Jardín Botánico · RIE
            </span>
          </button>

          {/* Zone 2: Primary navigation tabs */}
          <nav className="hidden md:flex items-center gap-7 h-full" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveTab(item.key)}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-rie-bark text-rie-espresso font-semibold'
                      : 'border-transparent text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              onClick={() => data && exportCleanedCsv(data.records)}
              disabled={!data}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#071416] bg-[#2AD4C5] hover:bg-[#53E2D5] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          className="md:hidden flex items-center gap-1 px-4 border-t border-border-hairline overflow-x-auto bg-surface"
          aria-label="Navegación móvil"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`px-3 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'border-rie-bark text-rie-espresso font-semibold'
                    : 'border-transparent text-ink-secondary'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Workspace global filter toolbar */}
      {data && activeTab !== 'galeria' && (
        <div className="bg-surface-subtle/80 border-b border-border-hairline">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-ink-muted font-medium">Filtro global:</span>
              <div
                className="flex items-center gap-1 p-0.5 bg-surface border border-border-hairline rounded-md"
                role="group"
                aria-label="Incluir registros humanos y domésticos"
              >
                <button
                  onClick={() => setIncludeHumans(false)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    !includeHumans ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Solo fauna silvestre
                </button>
                <button
                  onClick={() => setIncludeHumans(true)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    includeHumans ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Con humanos y domésticos
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-ink-muted hidden sm:inline">Criterio temporal:</span>
              <div
                className="flex items-center gap-1 p-0.5 bg-surface border border-border-hairline rounded-md"
                role="group"
                aria-label="Intervalo de independencia"
              >
                {(
                  [
                    { key: 'raw', label: 'Todos los registros' },
                    { key: '30m', label: 'Ind. 30 min' },
                    { key: '60m', label: 'Ind. 60 min' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setEventMode(opt.key)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      eventMode === opt.key
                        ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading && (
          <div className="space-y-6 animate-pulse" aria-live="polite" aria-busy="true">
            <div className="h-12 w-96 bg-surface-subtle rounded" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 bg-surface border border-border-hairline rounded-md" />
              ))}
            </div>
            <div className="h-80 bg-surface border border-border-hairline rounded-md" />
          </div>
        )}

        {error && !loading && (
          <div className="max-w-lg mx-auto my-12 bg-surface border border-border-hairline rounded-md p-6 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-threat mx-auto" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-ink-primary">
              Error al cargar los datos
            </h2>
            <p className="text-sm text-ink-secondary">{error}</p>
            <button
              onClick={() => void fetchData()}
              className="px-4 py-2 text-xs font-semibold text-[#071416] bg-[#2AD4C5] rounded-md hover:bg-[#53E2D5] transition-colors cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {data && !loading && !error && (
          <>
            {activeTab === 'inicio' && (
              <OverviewTab
                records={data.records}
                stations={data.stations}
                campaigns={data.campaigns}
                speciesCatalog={data.speciesCatalog}
                kml={data.kml}
                includeHumans={includeHumans}
                eventMode={eventMode}
                skippedControlRows={data.skippedControlRows}
              />
            )}
            {activeTab === 'geoportal' && (
              <GeoportalTab
                kml={data.kml}
                stations={data.stations}
                speciesCatalog={data.speciesCatalog}
                includeHumans={includeHumans}
              />
            )}
            {activeTab === 'efectividad' && (
              <StationEffectivenessTab
                records={data.records}
                stations={data.stations}
                speciesCatalog={data.speciesCatalog}
                includeHumans={includeHumans}
                eventMode={eventMode}
              />
            )}
            {activeTab === 'diversidad' && (
              <DiversityTab
                records={data.records}
                includeHumans={includeHumans}
                eventMode={eventMode}
              />
            )}
            {activeTab === 'conservacion' && (
              <ConservationTab
                records={data.records}
                speciesCatalog={data.speciesCatalog}
                eventMode={eventMode}
              />
            )}
            {activeTab === 'actividad' && (
              <ActivityTab
                records={data.records}
                speciesCatalog={data.speciesCatalog}
                eventMode={eventMode}
              />
            )}
            {activeTab === 'galeria' && (
              <MediaGalleryTab
                records={data.records}
                speciesCatalog={data.speciesCatalog}
              />
            )}
          </>
        )}
      </main>

      {/* Institutional footer */}
      <footer className="border-t border-border-hairline bg-surface mt-12">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex items-center gap-3">
            <img
              src={LOGOS.jardinBotanico}
              alt="Jardín Botánico Municipal Santa Cruz"
              className="w-10 h-10 rounded object-cover border border-border-hairline shrink-0"
            />
            <img
              src={LOGOS.rie}
              alt="Red de Información Ecológica"
              className="w-10 h-10 rounded-full object-contain bg-[#ECF4F2]/95 p-0.5 shrink-0"
            />
            <div className="flex flex-col">
              <span className="text-ink-secondary font-medium">
                Jardín Botánico Municipal · Red de Información Ecológica (RIE)
              </span>
              <span className="text-[11px] text-ink-muted">
                Rosely Lijerón, Adalberto A. Rojas Llanos &amp; Franco O. Echenique-Robles
              </span>
            </div>
          </div>
          <span className="font-mono text-center sm:text-right">
            {data
              ? `${uniqueStations} estaciones únicas · ${data.stations.length} despliegues · ${data.records.length.toLocaleString('es-BO')} registros`
              : 'Santa Cruz de la Sierra, Bolivia'}
          </span>
        </div>
      </footer>
    </div>
  );
}
