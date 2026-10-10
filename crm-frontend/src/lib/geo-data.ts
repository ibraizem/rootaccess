export interface GeoEntry {
  id: string;
  country: 'FR' | 'BE' | 'MA';
}

export interface GeoCountry extends GeoEntry {
  name: string;
  flag: string;
}

export interface GeoRegion extends GeoEntry {
  name: string;
  cities?: string[];
}

export interface GeoDept extends GeoEntry {
  region: string;
  code?: string;
  name: string;
  cities: string[];
}

export const COUNTRIES: GeoCountry[] = [
  { id: 'FR', country: 'FR', name: 'France', flag: '🇫🇷' },
  { id: 'BE', country: 'BE', name: 'Belgique', flag: '🇧🇪' },
  { id: 'MA', country: 'MA', name: 'Maroc', flag: '🇲🇦' },
];

export const REGIONS: GeoRegion[] = [
  // ── France (13 régions) ──────────────────────────────
  { id: 'fr-ara', country: 'FR', name: 'Auvergne-Rhône-Alpes' },
  { id: 'fr-bfc', country: 'FR', name: 'Bourgogne-Franche-Comté' },
  { id: 'fr-bzh', country: 'FR', name: 'Bretagne' },
  { id: 'fr-cvl', country: 'FR', name: 'Centre-Val de Loire' },
  { id: 'fr-cor', country: 'FR', name: 'Corse' },
  { id: 'fr-ges', country: 'FR', name: 'Grand Est' },
  { id: 'fr-hdf', country: 'FR', name: 'Hauts-de-France' },
  { id: 'fr-idf', country: 'FR', name: 'Île-de-France' },
  { id: 'fr-nor', country: 'FR', name: 'Normandie' },
  { id: 'fr-naq', country: 'FR', name: 'Nouvelle-Aquitaine' },
  { id: 'fr-occ', country: 'FR', name: 'Occitanie' },
  { id: 'fr-pdl', country: 'FR', name: 'Pays de la Loire' },
  { id: 'fr-pac', country: 'FR', name: "Provence-Alpes-Côte d'Azur" },
  // ── Belgique (3 régions) ──────────────────────────────
  { id: 'be-bru', country: 'BE', name: 'Bruxelles-Capitale' },
  { id: 'be-wal', country: 'BE', name: 'Wallonie' },
  { id: 'be-vlg', country: 'BE', name: 'Vlaanderen (Flandre)' },
  // ── Maroc (12 régions → villes directes, pas de départements) ──
  { id: 'ma-tth', country: 'MA', name: 'Tanger-Tétouan-Al Hoceïma', cities: ['Tanger', 'Tétouan', 'Al Hoceïma'] },
  { id: 'ma-orl', country: 'MA', name: 'Oriental', cities: ['Oujda', 'Berkane', 'Nador'] },
  { id: 'ma-fes', country: 'MA', name: 'Fès-Meknès', cities: ['Fès', 'Meknès'] },
  { id: 'ma-rab', country: 'MA', name: 'Rabat-Salé-Kénitra', cities: ['Rabat', 'Salé', 'Kénitra'] },
  { id: 'ma-bmk', country: 'MA', name: 'Béni Mellal-Khénifra', cities: ['Béni Mellal', 'Khénifra'] },
  { id: 'ma-cas', country: 'MA', name: 'Casablanca-Settat', cities: ['Casablanca', 'Settat', 'El Jadida', 'Mohammédia'] },
  { id: 'ma-mar', country: 'MA', name: 'Marrakech-Safi', cities: ['Marrakech', 'Safi', 'Essaouira'] },
  { id: 'ma-dra', country: 'MA', name: 'Drâa-Tafilalet', cities: ['Errachidia', 'Ouarzazate', 'Midelt'] },
  { id: 'ma-sou', country: 'MA', name: 'Souss-Massa', cities: ['Agadir', 'Inezgane', 'Taroudant'] },
  { id: 'ma-gue', country: 'MA', name: 'Guelmim-Oued Noun', cities: ['Guelmim', 'Tan-Tan'] },
  { id: 'ma-laa', country: 'MA', name: "Laâyoune-Sakia El Hamra", cities: ['Laâyoune', 'Boujdour'] },
  { id: 'ma-dak', country: 'MA', name: 'Dakhla-Oued Ed-Dahab', cities: ['Dakhla', 'Aousserd'] },
];

export const DEPARTMENTS: GeoDept[] = [
  // ── FRANCE ─────────────────────────────────────────
  // ARA
  { id: 'fr-01', region: 'fr-ara', code: '01', name: 'Ain', cities: ['Bourg-en-Bresse', 'Oyonnax'] },
  { id: 'fr-07', region: 'fr-ara', code: '07', name: 'Ardèche', cities: ['Privas', 'Aubenas'] },
  { id: 'fr-26', region: 'fr-ara', code: '26', name: 'Drôme', cities: ['Valence', 'Montélimar'] },
  { id: 'fr-38', region: 'fr-ara', code: '38', name: 'Isère', cities: ['Grenoble', "Saint-Martin-d'Hères", 'Échirolles', 'Vienne'] },
  { id: 'fr-42', region: 'fr-ara', code: '42', name: 'Loire', cities: ['Saint-Étienne', 'Roanne'] },
  { id: 'fr-63', region: 'fr-ara', code: '63', name: 'Puy-de-Dôme', cities: ['Clermont-Ferrand', "Cournon-d'Auvergne", 'Riom'] },
  { id: 'fr-69', region: 'fr-ara', code: '69', name: 'Rhône', cities: ['Lyon', 'Villeurbanne', 'Vénissieux', 'Caluire-et-Cuire', 'Bron'] },
  { id: 'fr-73', region: 'fr-ara', code: '73', name: 'Savoie', cities: ['Chambéry', "Aix-les-Bains"] },
  { id: 'fr-74', region: 'fr-ara', code: '74', name: 'Haute-Savoie', cities: ['Annecy', 'Thonon-les-Bains'] },
  // BFC
  { id: 'fr-21', region: 'fr-bfc', code: '21', name: "Côte-d'Or", cities: ['Dijon', 'Beaune'] },
  { id: 'fr-25', region: 'fr-bfc', code: '25', name: 'Doubs', cities: ['Besançon', 'Montbéliard'] },
  { id: 'fr-71', region: 'fr-bfc', code: '71', name: 'Saône-et-Loire', cities: ['Chalon-sur-Saône', 'Mâcon'] },
  // Bretagne
  { id: 'fr-29', region: 'fr-bzh', code: '29', name: 'Finistère', cities: ['Brest', 'Quimper'] },
  { id: 'fr-35', region: 'fr-bzh', code: '35', name: 'Ille-et-Vilaine', cities: ['Rennes', 'Saint-Malo', 'Fougères'] },
  { id: 'fr-56', region: 'fr-bzh', code: '56', name: 'Morbihan', cities: ['Lorient', 'Vannes'] },
  // CVL
  { id: 'fr-37', region: 'fr-cvl', code: '37', name: 'Indre-et-Loire', cities: ['Tours'] },
  { id: 'fr-45', region: 'fr-cvl', code: '45', name: 'Loiret', cities: ['Orléans'] },
  // Corse
  { id: 'fr-2a', region: 'fr-cor', code: '2A', name: 'Corse-du-Sud', cities: ['Ajaccio', 'Porto-Vecchio'] },
  { id: 'fr-2b', region: 'fr-cor', code: '2B', name: 'Haute-Corse', cities: ['Bastia'] },
  // Grand Est
  { id: 'fr-54', region: 'fr-ges', code: '54', name: 'Meurthe-et-Moselle', cities: ['Nancy'] },
  { id: 'fr-57', region: 'fr-ges', code: '57', name: 'Moselle', cities: ['Metz', 'Thionville'] },
  { id: 'fr-67', region: 'fr-ges', code: '67', name: 'Bas-Rhin', cities: ['Strasbourg', 'Haguenau', 'Schiltigheim'] },
  { id: 'fr-68', region: 'fr-ges', code: '68', name: 'Haut-Rhin', cities: ['Mulhouse', 'Colmar'] },
  // HDF
  { id: 'fr-59', region: 'fr-hdf', code: '59', name: 'Nord', cities: ['Lille', 'Roubaix', 'Tourcoing', 'Dunkerque', "Villeneuve-d'Ascq"] },
  { id: 'fr-60', region: 'fr-hdf', code: '60', name: 'Oise', cities: ['Beauvais', 'Compiègne'] },
  { id: 'fr-62', region: 'fr-hdf', code: '62', name: 'Pas-de-Calais', cities: ['Calais', 'Boulogne-sur-Mer', 'Arras'] },
  // IDF
  { id: 'fr-75', region: 'fr-idf', code: '75', name: 'Paris', cities: ['Paris'] },
  { id: 'fr-77', region: 'fr-idf', code: '77', name: 'Seine-et-Marne', cities: ['Melun', 'Meaux'] },
  { id: 'fr-78', region: 'fr-idf', code: '78', name: 'Yvelines', cities: ['Saint-Germain-en-Laye', 'Versailles'] },
  { id: 'fr-91', region: 'fr-idf', code: '91', name: 'Essonne', cities: ['Évry', 'Massy'] },
  { id: 'fr-92', region: 'fr-idf', code: '92', name: 'Hauts-de-Seine', cities: ['Nanterre', 'Boulogne-Billancourt'] },
  { id: 'fr-93', region: 'fr-idf', code: '93', name: 'Seine-Saint-Denis', cities: ['Saint-Denis', 'Montreuil'] },
  { id: 'fr-94', region: 'fr-idf', code: '94', name: 'Val-de-Marne', cities: ['Créteil', 'Vitry-sur-Seine'] },
  { id: 'fr-95', region: 'fr-idf', code: '95', name: "Val-d'Oise", cities: ['Cergy', 'Argenteuil'] },
  // Normandie
  { id: 'fr-14', region: 'fr-nor', code: '14', name: 'Calvados', cities: ['Caen', 'Bayeux'] },
  { id: 'fr-27', region: 'fr-nor', code: '27', name: 'Eure', cities: ['Évreux'] },
  { id: 'fr-76', region: 'fr-nor', code: '76', name: 'Seine-Maritime', cities: ['Le Havre', 'Rouen'] },
  // Nouvelle-Aquitaine
  { id: 'fr-16', region: 'fr-naq', code: '16', name: 'Charente', cities: ['Angoulême'] },
  { id: 'fr-17', region: 'fr-naq', code: '17', name: 'Charente-Maritime', cities: ['La Rochelle', 'Rochefort'] },
  { id: 'fr-24', region: 'fr-naq', code: '24', name: 'Dordogne', cities: ['Périgueux', 'Bergerac'] },
  { id: 'fr-33', region: 'fr-naq', code: '33', name: 'Gironde', cities: ['Bordeaux', 'Mérignac', 'Pessac', 'Talence'] },
  { id: 'fr-40', region: 'fr-naq', code: '40', name: 'Landes', cities: ['Dax', 'Mont-de-Marsan'] },
  { id: 'fr-64', region: 'fr-naq', code: '64', name: 'Pyrénées-Atlantiques', cities: ['Pau', 'Bayonne', 'Biarritz'] },
  // Occitanie
  { id: 'fr-11', region: 'fr-occ', code: '11', name: 'Aude', cities: ['Narbonne', 'Carcassonne'] },
  { id: 'fr-30', region: 'fr-occ', code: '30', name: 'Gard', cities: ['Nîmes', 'Alès'] },
  { id: 'fr-31', region: 'fr-occ', code: '31', name: 'Haute-Garonne', cities: ['Toulouse', 'Colomiers', 'Tournefeuille', 'Blagnac'] },
  { id: 'fr-34', region: 'fr-occ', code: '34', name: 'Hérault', cities: ['Montpellier', 'Béziers', 'Sète'] },
  { id: 'fr-66', region: 'fr-occ', code: '66', name: 'Pyrénées-Orientales', cities: ['Perpignan'] },
  // PDL
  { id: 'fr-44', region: 'fr-pdl', code: '44', name: 'Loire-Atlantique', cities: ['Nantes', 'Saint-Nazaire', 'Saint-Herblain', 'Rezé'] },
  { id: 'fr-49', region: 'fr-pdl', code: '49', name: 'Maine-et-Loire', cities: ['Angers', 'Saumur'] },
  { id: 'fr-85', region: 'fr-pdl', code: '85', name: 'Vendée', cities: ['La Roche-sur-Yon', 'Les Sables-d\'Olonne'] },
  // PACA
  { id: 'fr-06', region: 'fr-pac', code: '06', name: 'Alpes-Maritimes', cities: ['Nice', 'Cannes', 'Antibes', 'Grasse'] },
  { id: 'fr-13', region: 'fr-pac', code: '13', name: 'Bouches-du-Rhône', cities: ['Marseille', 'Aix-en-Provence', 'Aubagne', 'Martigues'] },
  { id: 'fr-83', region: 'fr-pac', code: '83', name: 'Var', cities: ['Toulon', 'Hyères', 'Draguignan'] },
  { id: 'fr-84', region: 'fr-pac', code: '84', name: 'Vaucluse', cities: ['Avignon', 'Carpentras'] },

  // ── BELGIQUE ─────────────────────────────────────────
  // Bruxelles-Capitale
  { id: 'be-bru', region: 'be-bru', name: 'Bruxelles-Capitale', cities: ['Bruxelles', 'Schaerbeek', 'Anderlecht', 'Molenbeek'] },
  // Wallonie
  { id: 'be-wal-brabant', region: 'be-wal', name: 'Brabant wallon', cities: ['Wavre', 'Ottignies-Louvain-la-Neuve', 'Nivelles'] },
  { id: 'be-wal-hainaut', region: 'be-wal', name: 'Hainaut', cities: ['Mons', 'Charleroi', 'Tournai', 'La Louvière'] },
  { id: 'be-wal-liege', region: 'be-wal', name: 'Liège', cities: ['Liège', 'Seraing', 'Verviers'] },
  { id: 'be-wal-luxembourg', region: 'be-wal', name: 'Luxembourg', cities: ['Arlon', 'Bastogne'] },
  { id: 'be-wal-namur', region: 'be-wal', name: 'Namur', cities: ['Namur'] },
  // Flandre
  { id: 'be-vlg-antwerpen', region: 'be-vlg', name: 'Antwerpen (Anvers)', cities: ['Anvers', 'Malines', 'Turnhout'] },
  { id: 'be-vlg-oost', region: 'be-vlg', name: 'Oost-Vlaanderen', cities: ['Gand', 'Alost', 'Saint-Nicolas'] },
  { id: 'be-vlg-vlaams', region: 'be-vlg', name: 'Vlaams-Brabant', cities: ['Louvain', 'Tienen'] },
  { id: 'be-vlg-limburg', region: 'be-vlg', name: 'Limburg', cities: ['Hasselt', 'Genk'] },
  { id: 'be-vlg-west', region: 'be-vlg', name: 'West-Vlaanderen', cities: ['Bruges', 'Courtrai', 'Ostende'] },
];

// ── Helpers ──────────────────────────────────────────────

export function getRegionsByCountry(country: string): GeoRegion[] {
  return REGIONS.filter(r => r.country === country);
}

export function getDeptsByRegion(regionId: string): GeoDept[] {
  return DEPARTMENTS.filter(d => d.region === regionId);
}

export function getDeptsByCountry(country: string): GeoDept[] {
  const regionIds = getRegionsByCountry(country).map(r => r.id);
  return DEPARTMENTS.filter(d => regionIds.includes(d.region));
}

export function regionHasDirectCities(regionId: string): boolean {
  const r = REGIONS.find(reg => reg.id === regionId);
  return !!r?.cities?.length;
}

export function getRegionCities(regionId: string): string[] {
  const r = REGIONS.find(reg => reg.id === regionId);
  return r?.cities ?? [];
}

export function resolveGeoToCities(
  geoCountries: string[],
  geoRegions: string[],
  geoDepartments: string[],
): string[] {
  if (geoDepartments.length > 0) {
    return geoDepartments.flatMap(id => DEPARTMENTS.find(d => d.id === id)?.cities ?? []);
  }
  if (geoRegions.length > 0) {
    const fromDepts = DEPARTMENTS.filter(d => geoRegions.includes(d.region)).flatMap(d => d.cities);
    const fromRegions = geoRegions.flatMap(id => {
      const r = REGIONS.find(reg => reg.id === id);
      return r?.cities ?? [];
    });
    return [...fromDepts, ...fromRegions];
  }
  if (geoCountries.length > 0) {
    const fromDepts = geoCountries.flatMap(c => getDeptsByCountry(c)).flatMap(d => d.cities);
    const fromRegions = geoCountries.flatMap(c => {
      if (c === 'MA') return REGIONS.filter(r => r.country === 'MA').flatMap(r => r.cities ?? []);
      return [];
    });
    return [...fromDepts, ...fromRegions];
  }
  return [];
}

export function getFrenchDeptCodes(geoDepartments: string[]): string[] {
  const depts = geoDepartments.length > 0
    ? DEPARTMENTS.filter(d => d.id.startsWith('fr-') && geoDepartments.includes(d.id))
    : DEPARTMENTS.filter(d => d.id.startsWith('fr-'));
  return depts.map(d => d.code!).filter(Boolean);
}
