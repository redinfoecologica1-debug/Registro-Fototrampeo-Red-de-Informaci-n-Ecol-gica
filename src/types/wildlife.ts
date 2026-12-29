export type DatasetKey = 'humeda' | 'seca' | 'dosel';
export type ScopeKey = 'general' | DatasetKey;
export type TaxonGroup = 'Mamíferos' | 'Aves' | 'Reptiles';
export type HabitatGroup = 'Chaqueño' | 'Chiquitano' | 'Río' | 'Dosel';
export type ThreatType = 'human' | 'dog' | 'cat';
export type EventFilterMode = 'raw' | '30m' | '60m';

export interface CameraRecord {
  id: string;
  dataset: DatasetKey;
  datasetLabel: string;
  ucpn: string;
  sitio: string;
  estacion: string;
  habitat: HabitatGroup;
  camara: string;
  revision: string;
  lat: number;
  lon: number;
  coordsCorrected: boolean;
  elevacion: number | null;
  instalacion: string;
  retiro: string;
  archivo: string;
  estado: string;
  fechaRaw: string;
  fecha: Date | null;
  fuenteFecha: string;
  duracionS: number | null;
  cientifico: string;
  comun: string;
  genero: string;
  familia: string;
  orden: string;
  claseOriginal: string;
  taxonGroup: TaxonGroup | null;
  taxonomiaEstado: string;
  taxonomiaId: string;
  taxonomiaPendiente: boolean;
  individuos: number;
  observaciones: string;
  videoEvaluable: boolean;
  videoConFauna: boolean;
  isHuman: boolean;
  isDomestic: boolean;
  threatType: ThreatType | null;
  timestampReliable: boolean;
  isIndependent30m: boolean;
  isIndependent60m: boolean;
}

export interface RevisionSpan {
  label: string;
  start: Date;
  end: Date;
  days: number;
  videos: number;
  evaluables: number;
  conFauna: number;
}

export interface StationSummary {
  id: string; // e.g., 'humeda:CHA1'
  key: DatasetKey;
  estacion: string;
  label: string;
  shortLabel: string;
  stratum: 'Sotobosque' | 'Dosel';
  habitat: HabitatGroup;
  lat: number;
  lon: number;
  coordsCorrected: boolean;
  elevacion: number | null;
  trapDays: number;
  trapDaysNote: string;
  calendarSpanDays: number;
  dateStart: string;
  dateEnd: string;
  totalVideos: number;
  evaluableVideos: number;
  faunaVideos: number;
  emptyVideos: number;
  uncertainVideos: number;
  setupVideos: number;
  captureSuccessPct: number;
  revisions: RevisionSpan[];
  timestampReliable: boolean;
  timestampWarning: string | null;
  unreliableRows: number;
  speciesList: string[];
  speciesCounts: Record<string, number>;
  color: string;
}

export interface CampaignSummary {
  key: DatasetKey;
  label: string;
  shortLabel: string;
  stratum: 'Sotobosque' | 'Dosel';
  stationCount: number;
  stationCodes: string[];
  trapDays: number;
  dateStart: string;
  dateEnd: string;
  totalVideos: number;
  evaluableVideos: number;
  faunaVideos: number;
  emptyVideos: number;
  uncertainVideos: number;
  setupVideos: number;
  captureSuccessPct: number;
  revisionsCount: number;
  unreliableRows: number;
  note: string;
  color: string;
}

export interface SpeciesSummary {
  cientifico: string;
  comun: string;
  taxonGroup: TaxonGroup;
  orden: string;
  familia: string;
  genero: string;
  taxonomiaEstado: string;
  taxonomiaPendiente: boolean;
  taxonomiaId: string;
  isHuman: boolean;
  isDomestic: boolean;
  threatType: ThreatType | null;
  totalRecords: number;
  totalIndividuals: number;
  humedaRecords: number;
  secaRecords: number;
  doselRecords: number;
  stationCount: number;
  independent30m: number;
  independent60m: number;
  reliableHours: number[];
  allHours: number[];
}

export interface KmlBoundary {
  name: string;
  sourceLayer: string;
  sourceCrs: string;
  areaHa: number;
  coordinates: [number, number][]; // [lat, lon]
}

export interface DiversityMetrics {
  label: string;
  nRecords: number;
  nIndividuals: number;
  q0Richness: number;
  q1ShannonExp: number;
  q2SimpsonInv: number;
  shannonH: number;
  simpson1MinusD: number;
  dominanceD: number;
  pielouJ: number;
  singletons: number;
  doubletons: number;
  chao1: number;
  chao1Note: string;
  sampleCompleteness: number; // 0-1
  speciesCounts: { cientifico: string; comun: string; taxonGroup: TaxonGroup; count: number; pct: number }[];
}

export interface RankAbundancePoint {
  rank: number;
  cientifico: string;
  comun: string;
  taxonGroup: TaxonGroup;
  count: number;
  relAbundance: number;
  logAbundance: number;
}

export interface AccumulationPoint {
  step: number;
  expectedSpecies: number;
  observedDate?: string;
}

export interface KdeCurvePoint {
  hour: number;
  label: string;
  densityA: number;
  densityB: number;
  overlap: number;
  threatHuman?: number;
  threatDog?: number;
  threatCat?: number;
}

export interface OverlapStats {
  delta: number;
  deltaType: 'Δ1' | 'Δ4';
  nA: number;
  nB: number;
  peakHourA: number | null;
  peakHourB: number | null;
  interpretation: string;
}

export interface LoadedPortalData {
  records: CameraRecord[];
  stations: StationSummary[];
  campaigns: CampaignSummary[];
  kml: KmlBoundary;
  speciesCatalog: SpeciesSummary[];
  skippedControlRows: number;
}

export type MediaMatchType = 'exact_file_station' | 'exact_file' | 'species_name' | 'station_only' | 'unmatched';

export interface DriveFolderInfo {
  id: string;
  name: string;
  url: string;
  fileCount: number;
  imageCount: number;
  videoCount: number;
  error?: string;
}

export interface DriveMediaItem {
  id: string;
  name: string;
  baseName: string;
  mimeType: string;
  mediaType: 'image' | 'video';
  sizeBytes: number | null;
  thumbnailLink: string | null;
  webViewLink: string;
  previewEmbedUrl: string;
  createdTime: string | null;
  modifiedTime: string | null;
  rootFolderId: string;
  rootFolderName: string;
  folderPath: string[]; // Breadcrumb from root folder down to parent
  inferredSeason: DatasetKey | null;
  inferredStation: string | null;
  matchType: MediaMatchType;
  matchedSpecies: string | null; // Normalized scientific name (uppercase)
  matchedRecords: CameraRecord[]; // Specific matched records (exact file or station)
}

export interface DriveScanResult {
  folders: DriveFolderInfo[];
  items: DriveMediaItem[];
  truncated: boolean;
}

