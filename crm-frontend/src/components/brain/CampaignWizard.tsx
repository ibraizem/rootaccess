// CampaignWizard — wizard 4 étapes pour concevoir une BrainCampaign.
//
// Mode copilote : à chaque étape l'IA propose, l'user édite/régénère/valide.
//   Étape 1 — Brief        : user saisit l'objectif libre
//   Étape 2 — ICP & Personas (IA → user édite)
//   Étape 3 — Templates copies (IA → user édite)
//   Étape 4 — Récap + validation (séquence + budget + bouton "Valider")
//
// État : `BrainCampaign` côté backend. Toute édition fait un PATCH partiel.
// Régénération d'une section : POST .../regenerate-section.

import React, { useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Mail,
  MessageSquare,
  Phone,
  Calendar,
  Wallet,
  Target,
  Users,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { CampaignDashboardView } from './CampaignDashboard';
import { useToast } from '../ui/Toast';
import {
  brainApi,
  type BrainCampaign,
  type CampaignPlan,
  type CampaignPlanSection,
} from '../../services/brain-api';

interface Props {
  workspaceId: string;
  /// Brouillon existant à éditer (mode édition). Si absent → mode création.
  initial?: BrainCampaign;
  onDone?: (campaign: BrainCampaign) => void;
}

type StepIndex = 0 | 1 | 2 | 3;

export const CampaignWizard: React.FC<Props> = ({ workspaceId, initial, onDone }) => {
  const { error: showError, success } = useToast();
  const [step, setStep] = useState<StepIndex>(initial ? 1 : 0);
  const [campaign, setCampaign] = useState<BrainCampaign | null>(initial ?? null);
  const [goal, setGoal] = useState(initial?.goal ?? '');
  const [busy, setBusy] = useState(false);
  const [regenerating, setRegenerating] = useState<CampaignPlanSection | null>(null);

  const handleCreate = async () => {
    if (goal.trim().length < 10) {
      showError('Décris ton objectif en au moins 10 caractères.');
      return;
    }
    setBusy(true);
    try {
      const draft = await brainApi.createCampaignDraft(workspaceId, goal);
      setCampaign(draft);
      success(`Brouillon créé`);
      setStep(1);
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePlan = async (newPlan: CampaignPlan) => {
    if (!campaign) return;
    try {
      const updated = await brainApi.updateCampaign(workspaceId, campaign.id, {
        plan: newPlan,
      });
      setCampaign(updated);
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    }
  };

  const handleRegenerate = async (section: CampaignPlanSection) => {
    if (!campaign) return;
    setRegenerating(section);
    try {
      const updated = await brainApi.regenerateSection(
        workspaceId,
        campaign.id,
        section,
      );
      setCampaign(updated);
      success(`Section ${section} régénérée`);
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setRegenerating(null);
    }
  };

  const handleValidate = async () => {
    if (!campaign) return;
    setBusy(true);
    try {
      const validated = await brainApi.validateCampaign(workspaceId, campaign.id);
      setCampaign(validated);
      success('Campagne validée — prête à exécuter');
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExecute = async () => {
    if (!campaign) return;
    setBusy(true);
    try {
      const executedCampaign = await brainApi.executeCampaign(workspaceId, campaign.id);
      // Recharge le BrainCampaign pour récupérer le nouveau status EXECUTING
      // + executedCampaignId.
      const updated = await brainApi.getCampaign(workspaceId, campaign.id);
      setCampaign(updated);
      success(
        `Exécution lancée — Campaign "${executedCampaign.name}" créé avec leads + tasks programmées`,
      );
      onDone?.(updated);
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  const stepLabels = ['Brief', 'ICP & Personas', 'Templates', 'Validation'];

  return (
    <div className="space-y-4">
      {/* Stepper */}
      <div className="flex items-center gap-2 text-xs">
        {stepLabels.map((label, i) => (
          <React.Fragment key={label}>
            <button
              onClick={() => campaign && i <= step + 1 && setStep(i as StepIndex)}
              disabled={!campaign && i > 0}
              className={`px-3 py-1.5 rounded-full font-bold uppercase tracking-wider transition ${
                i === step
                  ? 'bg-blue-600 text-white'
                  : i < step
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {i + 1}. {label}
            </button>
            {i < stepLabels.length - 1 && <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />}
          </React.Fragment>
        ))}
      </div>

      {/* Étape 1 — Brief */}
      {step === 0 && (
        <Card>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="text-blue-500" size={18} />
              <h3 className="font-bold text-lg">Brief de campagne</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Décris ce que tu veux accomplir. L'IA va proposer un plan complet
              basé sur ton audit Brain et le goal exprimé. Tu pourras tout
              éditer avant validation.
            </p>
            <textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={5}
              placeholder={`Exemples :
"Trouver 50 plombiers RGE en Auvergne-Rhône-Alpes dispos en juin pour pose de pompes à chaleur, ticket moyen 8k€"
"Recruter 3 commerciaux B2B IT en CDI avec expérience SaaS pour notre équipe Lyon"`}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-blue-500"
            />
            <Button onClick={handleCreate} isLoading={busy} disabled={busy || goal.trim().length < 10}>
              <Sparkles size={14} className="mr-1" />
              Générer le plan
            </Button>
          </div>
        </Card>
      )}

      {/* Étape 2 — ICP & Personas */}
      {step === 1 && campaign && (
        <div className="space-y-4">
          <SectionHeader
            icon={<Target className="text-orange-500" size={18} />}
            title="ICP affiné"
            onRegenerate={() => handleRegenerate('icp')}
            regenerating={regenerating === 'icp'}
          />
          <Card>
            <ICPEditor
              icp={campaign.plan.icpRefined}
              onChange={(next) =>
                handleUpdatePlan({ ...campaign.plan, icpRefined: next })
              }
            />
          </Card>

          <SectionHeader
            icon={<Users className="text-purple-500" size={18} />}
            title={`Personas (${campaign.plan.personas.length})`}
            onRegenerate={() => handleRegenerate('personas')}
            regenerating={regenerating === 'personas'}
          />
          <div className="grid md:grid-cols-2 gap-3">
            {campaign.plan.personas.length === 0 && (
              <Card>
                <div className="text-sm text-slate-500 italic">
                  Aucun persona — clique "Régénérer" pour générer.
                </div>
              </Card>
            )}
            {campaign.plan.personas.map((p, i) => (
              <Card key={i}>
                <PersonaView persona={p} />
              </Card>
            ))}
          </div>

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(0)}>← Brief</Button>
            <Button onClick={() => setStep(2)}>Templates →</Button>
          </div>
        </div>
      )}

      {/* Étape 3 — Templates */}
      {step === 2 && campaign && (
        <div className="space-y-4">
          <SectionHeader
            icon={<Mail className="text-blue-500" size={18} />}
            title={`Templates email (${campaign.plan.templates.email.length})`}
            onRegenerate={() => handleRegenerate('templates')}
            regenerating={regenerating === 'templates'}
          />
          <div className="space-y-3">
            {campaign.plan.templates.email.length === 0 && (
              <Card>
                <div className="text-sm text-slate-500 italic">
                  Aucun template — clique "Régénérer" pour générer.
                </div>
              </Card>
            )}
            {campaign.plan.templates.email.map((t) => (
              <Card key={t.id}>
                <TemplateView template={t} />
              </Card>
            ))}
          </div>

          {campaign.plan.templates.sms.length > 0 && (
            <>
              <SectionHeader
                icon={<MessageSquare className="text-emerald-500" size={18} />}
                title={`Templates SMS (${campaign.plan.templates.sms.length})`}
              />
              <div className="space-y-3">
                {campaign.plan.templates.sms.map((t) => (
                  <Card key={t.id}>
                    <TemplateView template={t} />
                  </Card>
                ))}
              </div>
            </>
          )}

          {campaign.plan.templates.callScript && (
            <>
              <SectionHeader
                icon={<Phone className="text-purple-500" size={18} />}
                title="Script appel"
              />
              <Card>
                <div className="text-sm whitespace-pre-wrap font-mono">
                  {campaign.plan.templates.callScript}
                </div>
              </Card>
            </>
          )}

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(1)}>← ICP & Personas</Button>
            <Button onClick={() => setStep(3)}>Validation →</Button>
          </div>
        </div>
      )}

      {/* Étape 4 — Validation */}
      {step === 3 && campaign && (
        <div className="space-y-4">
          <SectionHeader
            icon={<Calendar className="text-blue-500" size={18} />}
            title="Séquence multi-canal"
            onRegenerate={() => handleRegenerate('sequence')}
            regenerating={regenerating === 'sequence'}
          />
          <Card>
            <SequenceView sequence={campaign.plan.sequence} />
          </Card>

          <SectionHeader
            icon={<Wallet className="text-emerald-500" size={18} />}
            title="Volume + Budget estimé"
            onRegenerate={() => handleRegenerate('volume')}
            regenerating={regenerating === 'volume'}
          />
          <Card>
            <VolumeBudgetView plan={campaign.plan} />
          </Card>

          {/* État DRAFT → bouton "Valider la campagne" */}
          {campaign.status === 'DRAFT' && (
            <Card>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm uppercase tracking-wider mb-1">
                    Prêt à valider ?
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Valide pour passer le brouillon en état VALIDATED.
                    Tu pourras ensuite lancer l'exécution (création Campaign +
                    sourcing leads matching ICP + Tasks programmées).
                  </div>
                </div>
                <Button onClick={handleValidate} isLoading={busy} disabled={busy}>
                  Valider la campagne
                </Button>
              </div>
            </Card>
          )}

          {/* État VALIDATED → bouton "Lancer l'exécution" */}
          {campaign.status === 'VALIDATED' && (
            <Card>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm uppercase tracking-wider mb-1 text-blue-600">
                    ✓ Campagne validée — prête à exécuter
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    L'exécution va : (1) sourcer les leads du workspace qui matchent
                    l'ICP, (2) créer un Campaign CRM classique, (3) programmer une
                    Task par étape × lead. Idempotent.
                  </div>
                </div>
                <Button onClick={handleExecute} isLoading={busy} disabled={busy}>
                  Lancer l'exécution
                </Button>
              </div>
            </Card>
          )}

          {/* État EXECUTING+ → dashboard live Phase 3 */}
          {(campaign.status === 'EXECUTING' ||
            campaign.status === 'COMPLETED' ||
            campaign.status === 'ARCHIVED') && (
            <CampaignDashboardView
              workspaceId={workspaceId}
              campaignId={campaign.id}
            />
          )}

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(2)}>← Templates</Button>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Sub-components ─────────────────────────────────────────────────────

const SectionHeader: React.FC<{
  icon: React.ReactNode;
  title: string;
  onRegenerate?: () => void;
  regenerating?: boolean;
}> = ({ icon, title, onRegenerate, regenerating }) => (
  <div className="flex items-center justify-between gap-3">
    <div className="flex items-center gap-2">
      {icon}
      <h3 className="font-bold text-sm uppercase tracking-wider">{title}</h3>
    </div>
    {onRegenerate && (
      <Button
        variant="ghost"
        size="sm"
        onClick={onRegenerate}
        isLoading={regenerating}
        disabled={regenerating}
      >
        <RefreshCw size={12} className={`mr-1 ${regenerating ? 'animate-spin' : ''}`} />
        Régénérer
      </Button>
    )}
  </div>
);

const ICPEditor: React.FC<{
  icp: CampaignPlan['icpRefined'];
  onChange: (next: CampaignPlan['icpRefined']) => void;
}> = ({ icp, onChange }) => {
  const updateField = (
    field: keyof CampaignPlan['icpRefined'],
    raw: string,
  ) => {
    const arr = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onChange({ ...icp, [field]: arr });
  };
  return (
    <div className="grid sm:grid-cols-2 gap-3 text-sm">
      <div>
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Secteurs (NAF)</label>
        <Input
          value={icp.sectors.join(', ')}
          onChange={(e) => updateField('sectors', e.target.value)}
          placeholder="43.22A, 43.22B"
        />
      </div>
      <div>
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Tailles</label>
        <Input
          value={icp.sizes.join(', ')}
          onChange={(e) => updateField('sizes', e.target.value)}
          placeholder="TPE, PE"
        />
      </div>
      <div>
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Régions</label>
        <Input
          value={icp.regions.join(', ')}
          onChange={(e) => updateField('regions', e.target.value)}
          placeholder="69, 38, 73"
        />
      </div>
      <div>
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Critères additionnels</label>
        <Input
          value={icp.additionalCriteria.join(', ')}
          onChange={(e) => updateField('additionalCriteria', e.target.value)}
          placeholder="RGE, CA>500k€"
        />
      </div>
    </div>
  );
};

const PersonaView: React.FC<{ persona: CampaignPlan['personas'][0] }> = ({ persona }) => (
  <div className="space-y-2">
    <div className="font-bold text-sm">{persona.name}</div>
    <div className="text-xs text-slate-600 dark:text-slate-300">{persona.description}</div>
    <div className="grid grid-cols-2 gap-3 mt-2">
      <div>
        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-1">Pain points</div>
        <ul className="text-xs space-y-0.5 list-disc list-inside text-rose-600 dark:text-rose-400">
          {persona.painPoints.map((p, i) => <li key={i}>{p}</li>)}
        </ul>
      </div>
      <div>
        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-1">Value props</div>
        <ul className="text-xs space-y-0.5 list-disc list-inside text-emerald-600 dark:text-emerald-400">
          {persona.valueProps.map((v, i) => <li key={i}>{v}</li>)}
        </ul>
      </div>
    </div>
  </div>
);

const TemplateView: React.FC<{
  template: CampaignPlan['templates']['email'][0];
}> = ({ template }) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between gap-2">
      <div className="font-bold text-sm">{template.name}</div>
      {template.tags && template.tags.length > 0 && (
        <div className="flex gap-1">
          {template.tags.map((t) => (
            <span key={t} className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600">
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
    {template.subject && (
      <div className="text-xs">
        <span className="font-bold text-slate-500">Sujet : </span>
        <span>{template.subject}</span>
      </div>
    )}
    <div className="text-xs whitespace-pre-wrap font-mono bg-slate-50 dark:bg-slate-900 p-2 rounded">
      {template.body}
    </div>
  </div>
);

const SequenceView: React.FC<{ sequence: CampaignPlan['sequence'] }> = ({ sequence }) => {
  if (sequence.length === 0) {
    return <div className="text-sm text-slate-500 italic">Aucune étape — régénère pour générer.</div>;
  }
  return (
    <ol className="space-y-2">
      {sequence.map((s) => (
        <li key={s.order} className="flex items-center gap-3 text-sm">
          <div className="font-mono font-bold text-blue-600 dark:text-blue-400 min-w-[60px]">
            J+{s.offsetDays}
          </div>
          <div className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800">
            {s.channel}
          </div>
          <div className="flex-1">
            <span className="font-medium">{s.templateRef}</span>
            {s.condition && (
              <span className="text-xs text-slate-500 ml-2">— {s.condition}</span>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
};

const VolumeBudgetView: React.FC<{ plan: CampaignPlan }> = ({ plan }) => (
  <div className="grid sm:grid-cols-2 gap-4 text-sm">
    <div className="space-y-1.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Volume cible</div>
      <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
        {plan.volume.target.toLocaleString('fr-FR')} <span className="text-sm font-normal">leads</span>
      </div>
      <div className="text-xs text-slate-600 dark:text-slate-300">
        Deadline : {new Date(plan.volume.deadline).toLocaleDateString('fr-FR')} ·
        Cadence : {plan.volume.weeklyPace} / semaine
      </div>
    </div>
    <div className="space-y-1.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Budget total estimé</div>
      <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
        {plan.estimatedBudget.totalEur.toFixed(2)} €
      </div>
      <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
        <div>LLM : {plan.estimatedBudget.llmCostEur.toFixed(2)} €</div>
        <div>API scrape/maps : {plan.estimatedBudget.apiCostEur.toFixed(2)} €</div>
        <div>SMS : {plan.estimatedBudget.smsCostEur.toFixed(2)} €</div>
      </div>
    </div>
  </div>
);
