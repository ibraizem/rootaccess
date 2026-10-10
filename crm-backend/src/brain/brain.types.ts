// Types du briefing Allax Research Brain.
//
// `BrainBriefing` est sérialisé en JSONB dans `Workspace.briefing`.
// Source de vérité du contexte métier pour la phase "Concevoir"
// (génération de CampaignPlan).

export interface BrainBriefing {
  /// Incrémenté à chaque refresh, sert à invalider les caches frontend.
  version: number;
  generatedAt: string; // ISO 8601
  workspaceId: string;

  // ── Volumes globaux du workspace
  leadsTotal: number;
  leadsByStatus: Record<string, number>; // { NEW: 42, CONTACTED: 18, WON: 5, ... }
  campaignsTotal: number;
  campaignsActive: number;
  tasksTotal: number;
  tasksCompleted: number;

  // ── Performance par canal (calculée sur l'historique complet)
  channels: ChannelStats;

  // ── Templates gagnants (top 5 par reply rate ou conversion)
  topEmailTemplates: TemplateStat[];

  // ── ICP émergent (calculé sur les Leads WON)
  icpProfile: IcpProfile;

  // ── Personas types (clustering BGE-m3 sur les leads WON, k=3-5)
  personas: Persona[];

  // ── Insights narratifs (généré via /v1/answer côté RA)
  insights: BrainInsights;
}

export interface ChannelStats {
  email: {
    sent: number;
    opened: number;
    replied: number;
    openRate: number;   // 0..1
    replyRate: number;  // 0..1
  };
  sms: {
    sent: number;
    replied: number;
    replyRate: number;
  };
  call: {
    attempted: number;
    connected: number;
    connectRate: number;
    avgDurationSeconds: number;
  };
}

export interface TemplateStat {
  id: string;
  name: string;
  openRate: number;
  replyRate: number;
  conversions: number; // nb de Leads WON touchés par ce template
}

export interface IcpProfile {
  /// Top NAF/APE par nombre de leads WON, avec taux de conversion par secteur.
  topSectors: Array<{ naf: string; label?: string; count: number; conversionRate: number }>;
  /// Top buckets de taille (TPE / PME / ETI...).
  topSizes: Array<{ bucket: string; count: number; conversionRate: number }>;
  /// Top départements/régions FR.
  topRegions: Array<{ department: string; count: number; conversionRate: number }>;
  /// Score moyen des leads WON (sur l'échelle Allax intent 0..1).
  avgScoreWon: number | null;
  /// Temps moyen entre 1ère activity et passage en WON.
  avgTimeToCloseDays: number | null;
}

export interface Persona {
  /// Étiquette générée par LLM (ex: "Plombier RGE 2-5 salariés AURA").
  name: string;
  /// Nombre de leads WON dans ce cluster.
  clusterSize: number;
  /// Attributs typiques extraits par mode du cluster.
  typicalAttributes: {
    naf?: string;
    sizeBucket?: string;
    region?: string;
    avgIntent?: number;
  };
  /// 3 IDs de leads représentatifs (centroid + 2 voisins) pour exemples UI.
  representativeLeadIds: string[];
}

export interface BrainInsights {
  /// Patterns positifs observés ("Email mardi 10h convertit 3× mieux").
  whatWorks: string[];
  /// Patterns négatifs observés ("Templates >200 mots → baisse réponse").
  whatDoesntWork: string[];
  /// Recommandations actionnables pour la prochaine campagne.
  recommendations: string[];
}

// ═══════════════════════════════════════════════════════════════════════
// Phase 1.B — CampaignPlan
// ═══════════════════════════════════════════════════════════════════════
//
// Le `plan` sérialisé en JSONB dans `BrainCampaign.plan`. Brouillon généré
// par l'orchestrateur Brain en croisant briefing + goal user. Éditable
// section par section avant validation par l'utilisateur.

export type CampaignChannel = 'EMAIL' | 'SMS' | 'CALL';

export interface CampaignPlan {
  /// ICP affiné par l'IA (basé sur briefing + goal). Override les patterns
  /// détectés si le goal user vise un segment différent (ex: gros leads
  /// alors que l'historique gagnait sur du TPE).
  icpRefined: {
    sectors: string[];          // codes NAF/APE ou labels
    sizes: string[];             // buckets categorieEntreprise
    regions: string[];           // codes département FR
    /// Critères additionnels en langage libre ("CA > 500k€", "labellisé RGE")
    additionalCriteria: string[];
  };

  /// 3-5 personas détaillés générés par LLM.
  personas: CampaignPersona[];

  /// Canaux retenus pour cette campagne (sous-set de EMAIL/SMS/CALL).
  channels: CampaignChannel[];

  /// Séquence ordonnée des touchpoints. Step 0 = J+0, step N = J+offsetDays.
  sequence: SequenceStep[];

  /// Templates copies générés. Multiples variantes par canal pour A/B test.
  templates: {
    email: TemplateDraft[];
    sms: TemplateDraft[];
    callScript?: string;
  };

  /// Volumes cibles + cadence.
  volume: {
    target: number;            // nb de leads à toucher
    deadline: string;          // ISO date
    weeklyPace: number;        // leads par semaine
  };

  /// Budget estimé.
  estimatedBudget: {
    llmCostEur: number;        // coût LLM total (génération + scoring)
    apiCostEur: number;        // coût RA APIs (search/scrape/maps)
    smsCostEur: number;        // coût SMS provider
    totalEur: number;
  };
}

export interface CampaignPersona {
  /// Nom court ("Plombier RGE solo 1-3 salariés AURA").
  name: string;
  /// Description narrative 2-3 phrases (rôle, contexte, profil entreprise).
  description: string;
  /// Pain points identifiés (3-5 items).
  painPoints: string[];
  /// Value propositions à mettre en avant pour cette persona.
  valueProps: string[];
  /// Référence optionnelle à un cluster du briefing (`personas[i].name`).
  briefingPersonaRef?: string;
}

export interface SequenceStep {
  /// Numéro d'ordre (0-based).
  order: number;
  /// Décalage en jours depuis le début de campagne (step 0 = J+0).
  offsetDays: number;
  /// Canal utilisé pour cette touche.
  channel: CampaignChannel;
  /// Référence au template à utiliser (id local dans `templates.email[]` etc.).
  templateRef: string;
  /// Condition optionnelle d'envoi : "si pas de réponse à step N", etc.
  condition?: string;
  /// Notes libres pour le user (rappels, contexte).
  notes?: string;
}

export interface TemplateDraft {
  /// ID local au plan (référencé depuis SequenceStep.templateRef).
  id: string;
  /// Étiquette UI ("Email J0 variante A").
  name: string;
  /// Sujet (email uniquement, null pour SMS/call).
  subject?: string | null;
  /// Corps du template avec placeholders {{firstName}}, {{company}}, etc.
  body: string;
  /// Tags pour traçage (ex: ["variant-A", "short-form"]).
  tags?: string[];
}

// ═══════════════════════════════════════════════════════════════════════
// Phase 3 — Suivre (dashboard live + anomaly detection)
// ═══════════════════════════════════════════════════════════════════════

/// Snapshot KPI calculé à la demande pour un BrainCampaign EXECUTING.
/// Non persisté (ré-calculé à chaque GET /dashboard) — c'est de la donnée
/// dérivée à 100% des tables Task + Communication + EmailEvent + Lead.
export interface CampaignDashboard {
  brainCampaignId: string;
  executedCampaignId: string;
  status: string;
  generatedAt: string;

  // ── Avancement séquence
  tasksTotal: number;
  tasksPending: number;
  tasksInProgress: number;
  tasksCompleted: number;
  tasksOverdue: number;
  completionRate: number; // 0..1

  // ── Performance par canal (sur les Communications/EmailEvents liés)
  channels: {
    email: {
      sent: number;
      opened: number;
      replied: number;
      openRate: number;
      replyRate: number;
    };
    sms: {
      sent: number;
      replied: number;
      replyRate: number;
    };
    call: {
      attempted: number;
      connected: number;
      connectRate: number;
    };
  };

  // ── Funnel leads (par status, scoped aux leads liés au campaign)
  funnel: {
    leadsLinked: number;
    leadsByStatus: Record<string, number>; // { NEW: 50, CONTACTED: 18, WON: 3, ... }
  };

  // ── Time series : 14 derniers jours
  /// Une entrée par jour : tasks completed + communications outbound + replies inbound.
  timeline: Array<{
    date: string; // ISO YYYY-MM-DD
    tasksCompleted: number;
    outboundComms: number;
    inboundReplies: number;
  }>;

  // ── Comparaison vs briefing (si dispo)
  /// Détecte les écarts entre KPI campaign et benchmarks historiques.
  benchmarks: CampaignBenchmark | null;

  // ── Anomalies / alertes auto-détectées (règles déterministes)
  alerts: CampaignAlert[];
}

export interface CampaignBenchmark {
  /// Comparaison email open rate campaign vs historique briefing.
  emailOpenRateDelta: number | null; // ex: -0.15 = 15 points en dessous
  emailReplyRateDelta: number | null;
  smsReplyRateDelta: number | null;
  callConnectRateDelta: number | null;
}

export type CampaignAlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface CampaignAlert {
  id: string;
  severity: CampaignAlertSeverity;
  title: string;
  detail: string;
  /// Suggestion d'action concrète pour résoudre.
  suggestedAction?: string;
}

/// Suggestion de re-plan produite par LLM en analysant le dashboard.
/// L'utilisateur peut accepter/rejeter chaque suggestion individuellement.
export interface ReplanSuggestion {
  generatedAt: string;
  brainCampaignId: string;
  /// Diagnostic textuel global (2-3 phrases).
  diagnosis: string;
  /// Actions concrètes proposées, par ordre de priorité.
  actions: Array<{
    target: 'templates' | 'sequence' | 'icp' | 'volume';
    summary: string; // "Raccourcir le 1er email de 240→100 mots"
    rationale: string; // Pourquoi
  }>;
}
