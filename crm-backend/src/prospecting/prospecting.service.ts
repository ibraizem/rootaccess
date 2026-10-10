import { Injectable, Logger, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { PrismaService } from '../prisma/prisma.service';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { RaApiService } from '../ra-api/ra-api.service';
import { LeadsService } from '../leads/leads.service';

@Injectable()
export class ProspectingService {
  private readonly logger = new Logger(ProspectingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly raApi: RaApiService,
    @Inject(forwardRef(() => LeadsService))
    private readonly leadsService: LeadsService,
  ) { }

  async searchCompanies(
    params: {
      nafCode?: string;
      location?: string;
      query?: string;
      limit?: number;
      isRgeOnly?: boolean;
      sources?: string[];
    },
    req?: any,
  ) {
    const { nafCode, location, query, limit = 50, isRgeOnly = false } = params;

    // L'API recherche-entreprises.api.gouv.fr accepte max 25 résultats par page
    // ET limite le nombre total de pages (~4 pages max = 100 résultats)
    const API_MAX_PER_PAGE = 25;
    const API_MAX_PAGES = 4;

    // On demande 2x plus de résultats pour post-filtrer strictement par NAF + département
    const fetchLimit = Math.min(limit * 2, API_MAX_PER_PAGE * API_MAX_PAGES);

    // Détecter si la location est un département pour le post-filtrage strict
    const isDepartmentSearch = location && /^[0-9AB]{2,3}$/i.test(location);
    const targetDepartment = isDepartmentSearch ? location.toUpperCase() : null;
    // Normaliser le code NAF pour comparaison (sans point : 43.22A → 4322A)
    const targetNafNormalized = nafCode ? nafCode.replace(/\./g, '') : null;

    // Construire l'URL de base (sans per_page ni page, ajoutés lors de la pagination)
    let baseUrl = `https://recherche-entreprises.api.gouv.fr/search?`;
    const urlParams: string[] = [];

    // Nettoyage de la query (suppression des espaces si c'est un identifiant numérique)
    const cleanedQuery = query?.replace(/\s/g, '');
    if (cleanedQuery) {
      urlParams.push(`q=${encodeURIComponent(cleanedQuery)}`);
    }

    if (nafCode) {
      urlParams.push(`activite_principale=${nafCode}`);
    }

    // Gestion de la localisation (autorisée même si query est présent pour filtrer géographiquement)
    if (location) {
      if (isDepartmentSearch) {
        urlParams.push(`departement=${location.toUpperCase()}`);
      } else if (/^[0-9]{5}$/.test(location)) {
        urlParams.push(`code_postal=${location}`);
      } else if (!cleanedQuery) {
        urlParams.push(`commune=${encodeURIComponent(location)}`);
      }
    }

    if (isRgeOnly) {
      urlParams.push(`est_rge=true`);
    }

    baseUrl += urlParams.join('&');

    try {
      // Pagination : récupérer les résultats par tranches de 25 max, max 4 pages
      let allResults: any[] = [];
      const totalPages = Math.min(Math.ceil(fetchLimit / API_MAX_PER_PAGE), API_MAX_PAGES);

      for (let page = 1; page <= totalPages; page++) {
        const remaining = fetchLimit - allResults.length;
        if (remaining <= 0) break;
        const perPage = Math.min(remaining, API_MAX_PER_PAGE);
        const paginatedUrl = `${baseUrl}${urlParams.length > 0 ? '&' : ''}per_page=${perPage}&page=${page}`;

        this.logger.log(`Appel Sirene page ${page}/${totalPages}: ${paginatedUrl}`);

        try {
          const response = await firstValueFrom(this.httpService.get(paginatedUrl));
          const pageResults = response.data.results || [];
          allResults = allResults.concat(pageResults);

          // Si on a moins de résultats que demandé, il n'y a plus de pages
          if (pageResults.length < perPage) break;
        } catch (pageError) {
          this.logger.warn(`Page ${page} échouée: ${pageError.response?.status || pageError.message} — arrêt pagination`);
          break; // Arrêter la pagination plutôt que crasher tout
        }
      }

      this.logger.log(`Sirene a retourné ${allResults.length} résultats bruts`);

      const companies = allResults.map(companyData => {
        const siege = companyData.siege;
        const officialName = companyData.nom_complet || companyData.nom_raison_sociale || companyData.unite_legale?.denomination || companyData.nom_complet;

        const companyNaf = companyData.activite_principale || siege?.activite_principale || '';

        // Extraction du dirigeant principal (même logique)
        const firstDirigeant = companyData.dirigeants && companyData.dirigeants.length > 0
          ? `${companyData.dirigeants[0].prenoms || ''} ${companyData.dirigeants[0].nom || ''}`.trim()
          : 'N/A';

        return {
          siren: companyData.siren,
          company: officialName,
          address: siege?.adresse || '',
          city: siege?.libelle_commune || '',
          postalCode: siege?.code_postal || '',
          activitePrincipale: companyNaf,
          dateCreation: companyData.date_creation,
          etatAdministratif: companyData.etat_administratif,
          leaderName: firstDirigeant,
          isRge: companyData.complements?.rge || false,
          rating: null as number | null,
          reviewCount: 0,
          gmbUrl: null as string | null,
          alreadyInDb: false,
          phone: null as string | null,
          website: null as string | null,
          hasGoogleData: false,
          siret: siege?.siret,
          categorie_entreprise: companyData.categorie_entreprise,
          isSireneConfirmed: true
        };
      });

      // POST-FILTRAGE STRICT : l'API Sirene retourne des résultats approximatifs
      // On filtre strictement par code NAF exact et département exact
      let filtered = companies;

      if (targetNafNormalized) {
        filtered = filtered.filter(c => {
          const companyNafNorm = (c.activitePrincipale || '').replace(/\./g, '');
          return companyNafNorm === targetNafNormalized;
        });
        this.logger.log(`Après filtrage NAF strict (${nafCode}): ${filtered.length}/${companies.length} entreprises`);
      }

      if (targetDepartment) {
        filtered = filtered.filter(c => {
          const cp = c.postalCode || '';
          // Gestion Corse (2A, 2B) et DOM-TOM (3 chiffres)
          if (targetDepartment === '2A') return cp.startsWith('200') || cp.startsWith('201');
          if (targetDepartment === '2B') return cp.startsWith('202') || cp.startsWith('206');
          if (targetDepartment.length === 3) return cp.startsWith(targetDepartment);
          return cp.startsWith(targetDepartment);
        });
        this.logger.log(`Après filtrage département strict (${targetDepartment}): ${filtered.length} entreprises`);
      }

      // Ne garder que les entreprises actives
      filtered = filtered.filter(c => c.etatAdministratif === 'A');

      // Limiter au nombre demandé
      const finalResults = filtered.slice(0, limit);

      // Marquer les entreprises déjà présentes en base (détection doublons)
      const sirens = finalResults.map(c => c.siren).filter(Boolean);
      if (sirens.length > 0) {
        const existingLeads = await this.prisma.lead.findMany({
          where: { siren: { in: sirens } },
          select: { siren: true }
        });
        const existingSirens = new Set(existingLeads.map(l => l.siren));
        finalResults.forEach(c => {
          if (existingSirens.has(c.siren)) {
            c.alreadyInDb = true;
          }
        });
        this.logger.log(`Doublons détectés : ${existingLeads.length}/${finalResults.length} entreprises déjà en base`);
      }

      this.logger.log(`Résultats finaux : ${finalResults.length} entreprises (sur ${companies.length} bruts → ${filtered.length} après filtrage)`);

      // Enrichissement Maps (via RA, sources='gmb' conservé pour compat front).
      // Un seul fournisseur data côté serveur — plus de call Google Places direct.
      if (params.sources?.includes('gmb') && req) {
        await Promise.all(
          finalResults.map(async (c) => {
            try {
              const cleanName = c.company.split('(')[0].trim();
              const textQuery = `${cleanName} ${c.postalCode || ''} ${c.city || ''}`.trim();
              const resp = await this.raApi.mapsSearch(req, {
                query: textQuery,
                location: c.city || undefined,
                language: 'fr',
                limit: 1,
              });
              const place = resp.results?.[0];
              if (!place) return;

              const name = (place.name || '').toLowerCase();
              const cleanNameLower = cleanName.toLowerCase();
              // Cohérence minimale du nom — évite d'agréger des fiches sans rapport.
              if (name.includes(cleanNameLower) || cleanNameLower.includes(name)) {
                c.rating = place.rating || 0;
                c.reviewCount = place.review_count || 0;
                c.gmbUrl = place.google_maps_url || null;
                c.phone = place.phone || null;
                c.website = place.website || null;
                c.hasGoogleData = true;
              }
            } catch (e: any) {
              this.logger.warn(`Erreur enrichissement Maps pour ${c.company}: ${e.message}`);
            }
          }),
        );

        // Priorisation des résultats avec numéro de téléphone.
        finalResults.sort((a, b) => {
          if (a.phone && !b.phone) return -1;
          if (!a.phone && b.phone) return 1;
          return 0;
        });
      }

      this.logger.log(`Recherche terminée : ${finalResults.length} entreprises (NAF=${nafCode}, dept=${targetDepartment})`);
      return finalResults;
    } catch (error) {
      const detail = error.response?.data ? JSON.stringify(error.response.data) : error.message;
      this.logger.error(`Erreur recherche Sirene: ${detail}`);
      throw new Error(`Erreur recherche Sirene: ${error.response?.data?.erreur || error.response?.statusText || error.message}`);
    }
  }

  async importToCampaign(campaignId: string, companies: any[], userId: string, req?: any) {
    let count = 0;

    // Récupérer les infos de la campagne (notamment le workspaceId)
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { workspaceId: true }
    });

    if (!campaign) {
      throw new Error(`Campagne ${campaignId} introuvable.`);
    }

    const workspaceId = campaign.workspaceId;

    for (const company of companies) {
      try {
        // 1. Chercher si le lead existe déjà globalement par SIREN
        let lead = await this.prisma.lead.findFirst({
          where: { siren: company.siren }
        });

        let isNew = false;
        if (!lead) {
          isNew = true;
          // 2. Créer le lead s'il n'existe pas (même logique que enrichLeadLocal)
          lead = await this.prisma.lead.create({
            data: {
              company: company.company,
              address: company.address,
              city: company.city,
              postalCode: company.postalCode,
              siren: company.siren,
              siret: company.siret,
              phone: company.phone,
              status: 'NEW',
              workspaceId: workspaceId,
              source: 'PROSPECTING_SIRENE',
              enrichmentStatus: 'IN_PROGRESS', // Démarre en cours d'enrichissement
              contactName: company.leaderName || 'Artisan',
              email: 'pending@prospect.fr',
              // Mêmes champs que enrichLeadLocal
              artisanStatus: company.activitePrincipale,
              customFields: {
                activite_principale: company.activitePrincipale,
                activite_libelle: company.activitePrincipale, // TODO: mapper avec NAF_MAPPING si disponible
                gerant: company.leaderName,
                categorie_entreprise: company.categorie_entreprise,
                date_creation_sirene: company.dateCreation,
                isRge: company.isRge,
                isSireneConfirmed: company.isSireneConfirmed,
                website: company.website,
                google_rating: company.rating,
                google_reviews: company.reviewCount,
                gmbUrl: company.gmbUrl
              },
              enrichedData: {
                sirene: company,
                gmb: company.hasGoogleData ? {
                  website: company.website,
                  phone: company.phone,
                  rating: company.rating,
                  reviewCount: company.reviewCount,
                  gmbUrl: company.gmbUrl
                } : null
              },
              rating: company.rating || 0,
              reviewCount: company.reviewCount || 0,
              gmbUrl: company.gmbUrl
            }
          });
        }

        // 3. Lier le lead à la campagne via CampaignLead (many-to-many)
        const link = await this.prisma.campaignLead.findUnique({
          where: {
            campaignId_leadId: {
              campaignId: campaignId,
              leadId: lead.id
            }
          }
        });

        if (!link) {
          await this.prisma.campaignLead.create({
            data: {
              campaignId: campaignId,
              leadId: lead.id
            }
          });
          count++;
        }

        // 4. Lancer l'enrichissement complet en arrière-plan si nouvellement créé
        if (isNew) {
          this.leadsService.enrichLeadFullBackground(lead.id, req || {}).catch((err) => {
            this.logger.error(`Erreur enrichLeadFullBackground pour ${lead.id}: ${err.message}`);
          });
        }
      } catch (err) {
        this.logger.error(`Erreur import lead ${company.siren}: ${err.message}`);
      }
    }

    return { importedCount: count };
  }
}
