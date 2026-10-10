/**
 * Lexique dynamique selon le type de processus.
 * Évite la duplication de getTerm() dans chaque fichier.
 */
export const getWorkflowTerm = (type?: string) => {
    if (type === 'PROSPECTION') {
        return {
            cdoLabel: 'Client',
            selectCdo: 'Sélectionner le client',
            cdoName: "Nom de l'entreprise (Client)",
            target: 'Objectif business',
            produced: 'Clients acquis',
            unit: 'client',
            units: 'clients',
            selection: 'intéressé',
            validation: 'signé',
            objective: 'Objectif business',
            order: 'Commande',
            orderLong: 'Plan de marche',
            pdm: 'Commande',
            unitPrice: 'coût client acquis',
            stage1: 'Phase 1 : Prospection',
            stage2: 'Passage en Qualification',
            phase1: 'Prospection',
            phase2: 'Vente',
            pageTitle: 'Gestion des Prospects',
            pipelineLabel: 'Pipeline Prospects',
            ordersTab: 'Objectif clients',
            inProgress: 'clients en attente',
        };
    }
    if (type === 'RECRUITMENT') {
        return {
            cdoLabel: 'Recruteur',
            selectCdo: 'Sélectionner le recruteur',
            cdoName: "Nom de l'entreprise (Recruteur)",
            target: 'Objectif recrutement',
            produced: 'Partenaires recrutés',
            unit: 'partenaire',
            units: 'partenaires',
            selection: 'sélectionné',
            validation: 'recruté',
            objective: 'Objectif recrutement',
            order: 'Plan de marche',
            orderLong: 'Plan de marche industriel',
            pdm: 'PDM',
            unitPrice: 'coût partenaire recruté',
            stage1: 'Phase 1 : Sourcing',
            stage2: 'Passage en Phase 2',
            phase1: 'Sourcing IA',
            phase2: 'Recrutement',
            pageTitle: 'Sourcing Partenaires IA',
            pipelineLabel: 'Pipeline Candidats',
            ordersTab: 'Objectif partenaires',
            inProgress: 'partenaires en attente/en cours',
        };
    }
    return {
        cdoLabel: 'Recruteur',
        selectCdo: 'Sélectionner le recruteur',
        cdoName: "Nom de l'entreprise (Recruteur)",
        target: 'Objectif',
        produced: 'Produits',
        unit: 'unité',
        units: 'unités',
        selection: 'sélectionné',
        validation: 'validé',
        objective: 'Objectif',
        order: 'Plan de marche',
        orderLong: 'Plan de marche',
        pdm: 'PDM',
        unitPrice: 'coût unitaire',
        stage1: 'Phase 1',
        stage2: 'Phase 2',
        phase1: 'Phase 1',
        phase2: 'Phase 2',
        pageTitle: 'Pipeline',
        pipelineLabel: 'Pipeline',
        ordersTab: 'Objectifs',
        inProgress: 'en cours',
    };
};

export type WorkflowTerms = ReturnType<typeof getWorkflowTerm>;
