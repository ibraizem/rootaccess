// AllaxSection — onglet "Allax" du LeadDetailsDrawer.
//
// Lit `lead.allaxData` (payload LeadExtractData snapshoté lors de la dernière
// extraction RA) et le rend via LeadResultCard (composant partagé avec les
// pages Allax Lead /lead/extract et /lead/history).
//
// Bouton "Re-extraire" → relance une extraction côté RA si on a un
// allaxDomain. Le webhook RA → CRM re-pousse le résultat dans le même Lead
// (upsert via (workspaceId, allaxDomain)) sans dupliquer.

import React, { useState } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { LeadResultCard } from './LeadResultCard';
import { raApi, type LeadExtractData } from '../../services/ra-api';
import type { Lead } from '../../types';

interface Props {
  lead: Lead;
}

export const AllaxSection: React.FC<Props> = ({ lead }) => {
  const { error: showError, success } = useToast();
  const [reextracting, setReextracting] = useState(false);
  const [overrideData, setOverrideData] = useState<LeadExtractData | null>(null);

  // Source de vérité : override si on vient de re-extraire, sinon le snapshot
  // stocké dans la colonne `allaxData`. Pas de fetch séparé — le webhook RA
  // → CRM rafraîchit déjà `allaxData` lors de chaque extract.
  const data = (overrideData ?? (lead.allaxData as LeadExtractData | null));

  const reextract = async () => {
    if (!lead.allaxDomain) {
      showError('Pas de domaine Allax associé à ce lead.');
      return;
    }
    setReextracting(true);
    try {
      // Tier Max par défaut (V2 = full scoring + decision_makers + recherche avancée LinkedIn).
      const r = await raApi.leadsExtract({ domain: lead.allaxDomain }, true);
      setOverrideData(r);
      success('Lead ré-extrait. Le CRM est mis à jour en arrière-plan.');
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setReextracting(false);
    }
  };

  if (!data) {
    return (
      <Card>
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <AlertCircle size={16} />
          Aucune donnée Allax pour ce lead. Lancez une extraction depuis{' '}
          <a
            href="#/lead/extract"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            Allax Lead → Extraction
          </a>
          {' '}pour enrichir.
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          Snapshot Allax · {lead.allaxExtractedAt
            ? new Date(lead.allaxExtractedAt).toLocaleString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'date inconnue'}
        </div>
        {lead.allaxDomain && (
          <Button
            variant="outline"
            size="sm"
            onClick={reextract}
            isLoading={reextracting}
            disabled={reextracting}
          >
            <RefreshCw size={12} className={`mr-1 ${reextracting ? 'animate-spin' : ''}`} />
            Re-extraire
          </Button>
        )}
      </div>
      <LeadResultCard data={data} />
    </div>
  );
};
