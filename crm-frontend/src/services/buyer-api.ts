import axios, { AxiosInstance } from 'axios';

const host = globalThis.location?.hostname || 'localhost';
const BUYER_API_URL = import.meta.env.VITE_API_URL || `http://${host}:3001/api`;

const buyerClient: AxiosInstance = axios.create({
  baseURL: BUYER_API_URL,
  timeout: 30_000,
  withCredentials: true,
});

export interface CatalogArtisan {
  id: string;
  company: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  department: string | null;
  metiers: string[];
  isRge: boolean;
  noteGoogle: string | null;
  nombreAvis: string | null;
  lienGoogleMaps: string | null;
  certifications: any;
  qualiteArtisanale: string | null;
  categorieEntreprise: string | null;
}

export interface CatalogResult {
  items: CatalogArtisan[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BuyerLot {
  id: string;
  workspaceId: string;
  label: string;
  criteria: Record<string, string>;
  artisanIds: string[];
  artisanCount: number;
  unitPrice: number;
  priceTotal: number;
  paymentStatus: 'PENDING' | 'PAID' | 'CANCELLED';
  exportPath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CheckoutResult {
  lot: BuyerLot;
  checkoutUrl: string;
}

export const METIERS = [
  { code: 'PLOM', label: 'Plombier' },
  { code: 'ELEC', label: 'Électricien' },
  { code: 'SERR', label: 'Serrurier' },
  { code: 'CHAU', label: 'Chauffagiste' },
  { code: 'MENU', label: 'Menuisier' },
  { code: 'PEIN', label: 'Peintre' },
  { code: 'VITR', label: 'Vitrier' },
  { code: 'CLIM', label: 'Climaticien' },
  { code: 'MACO', label: 'Maçon' },
  { code: 'COUV', label: 'Couvreur' },
  { code: 'ELAG', label: 'Élagueur' },
  { code: 'JARD', label: 'Jardinier' },
  { code: 'MECA', label: 'Mécanicien' },
  { code: 'CARRE', label: 'Carreleur' },
  { code: 'PLAT', label: 'Plâtrier' },
  { code: 'ISOL', label: 'Isolateur' },
  { code: 'FUME', label: 'Fumiste' },
  { code: 'POMP', label: 'Pompier pro' },
  { code: 'ASSA', label: 'Assainissement' },
  { code: 'TOIT', label: 'Toiturier' },
  { code: 'CHAR', label: 'Charpentier' },
  { code: 'DEMO', label: 'Démolisseur' },
  { code: 'TERR', label: 'Terrassier' },
  { code: 'SOLS', label: 'Solver' },
  { code: 'CLOT', label: 'Clôturier' },
  { code: 'PORT', label: 'Portail automatique' },
  { code: 'PISC', label: 'Piscinier' },
  { code: 'SONO', label: 'Sonorisation' },
  { code: 'SECU', label: 'Sécurité' },
  { code: 'NETT', label: 'Nettoyage' },
];

export const buyerApi = {
  async catalog(params: {
    search?: string; metier?: string; department?: string;
    isRge?: boolean; minRating?: number; page?: number; pageSize?: number;
  }): Promise<CatalogResult> {
    const r = await buyerClient.get<CatalogResult>('/buyer/catalog', { params: { ...params, pageSize: params.pageSize ?? 50 } });
    return r.data;
  },

  async createLot(dto: { label: string; unitPrice: number; criteria: Record<string, string> }, successUrl: string, cancelUrl: string): Promise<CheckoutResult> {
    const r = await buyerClient.post<CheckoutResult>(
      `/buyer/lots?successUrl=${encodeURIComponent(successUrl)}&cancelUrl=${encodeURIComponent(cancelUrl)}`,
      dto,
    );
    return r.data;
  },

  async myLots(): Promise<BuyerLot[]> {
    const r = await buyerClient.get<BuyerLot[]>('/buyer/lots');
    return r.data;
  },
};
