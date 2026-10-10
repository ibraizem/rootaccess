// CampaignsPanel — onglet "Campagnes" du BrainDetail.
//
// 2 modes :
//  - liste (toutes BrainCampaign du workspace, du plus récent au plus ancien)
//  - édition d'un brouillon via CampaignWizard
// + bouton "Nouvelle campagne" qui ouvre le wizard en mode création.

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Sparkles } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { brainApi, type BrainCampaign } from '../../services/brain-api';
import { CampaignWizard } from './CampaignWizard';

interface Props {
  workspaceId: string;
}

type Mode =
  | { type: 'list' }
  | { type: 'wizard'; initial?: BrainCampaign };

export const CampaignsPanel: React.FC<Props> = ({ workspaceId }) => {
  const { error: showError } = useToast();
  const [campaigns, setCampaigns] = useState<BrainCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Mode>({ type: 'list' });

  const reload = async () => {
    setLoading(true);
    try {
      const list = await brainApi.listCampaigns(workspaceId);
      setCampaigns(list);
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
  }, [workspaceId]);

  if (mode.type === 'wizard') {
    return (
      <div className="space-y-3">
        <button
          onClick={() => {
            setMode({ type: 'list' });
            reload();
          }}
          className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
        >
          <ArrowLeft size={14} /> Retour à la liste
        </button>
        <CampaignWizard
          workspaceId={workspaceId}
          initial={mode.initial}
          onDone={() => {
            setMode({ type: 'list' });
            reload();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-lg">Campagnes Brain</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Brouillons générés par l'orchestrateur Allax Research, à valider avant exécution.
          </p>
        </div>
        <Button onClick={() => setMode({ type: 'wizard' })}>
          <Plus size={14} className="mr-1" />
          Nouvelle campagne
        </Button>
      </div>

      {loading && (
        <Card>
          <div className="text-sm text-slate-500">Chargement...</div>
        </Card>
      )}

      {!loading && campaigns.length === 0 && (
        <Card>
          <div className="flex flex-col items-center gap-3 py-8">
            <Sparkles className="text-blue-500" size={32} />
            <div className="text-center max-w-md">
              <h3 className="font-bold text-lg mb-2">Aucune campagne pour l'instant</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Allax Research peut générer un plan complet (ICP, personas, templates
                email/SMS/appel, séquence, budget) à partir d'un objectif libre. Tu
                gardes la main : édite chaque section, régénère si besoin, valide
                quand tu es prêt.
              </p>
            </div>
            <Button onClick={() => setMode({ type: 'wizard' })}>
              <Sparkles size={14} className="mr-1" />
              Lancer ma première campagne
            </Button>
          </div>
        </Card>
      )}

      {!loading && campaigns.length > 0 && (
        <div className="space-y-2">
          {campaigns.map((c) => (
            <Card
              key={c.id}
              onClick={() => setMode({ type: 'wizard', initial: c })}
              className="cursor-pointer"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm truncate">{c.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">{c.goal}</div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {new Date(c.createdAt).toLocaleDateString('fr-FR', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                    {c.estimatedVolume != null && (
                      <> · {c.estimatedVolume} leads cible</>
                    )}
                    {c.estimatedBudgetEur != null && (
                      <> · ~{Number(c.estimatedBudgetEur).toFixed(2)} €</>
                    )}
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

const StatusBadge: React.FC<{ status: BrainCampaign['status'] }> = ({ status }) => {
  const styles: Record<BrainCampaign['status'], string> = {
    DRAFT: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    VALIDATED: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    EXECUTING: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    COMPLETED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    ARCHIVED: 'bg-slate-50 text-slate-500 dark:bg-slate-900 dark:text-slate-500',
  };
  return (
    <span
      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded ${styles[status]}`}
    >
      {status}
    </span>
  );
};
