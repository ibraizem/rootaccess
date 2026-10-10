import React, { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2, Plus, Minus, ShoppingCart, RefreshCw, AlertTriangle, Zap, Building2, Coins, Megaphone } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { PageHeader } from '../../components/PageHeader';
import {
  allaxBillingApi,
  type AllaxCurrentPlan,
  type AllaxUsageSnapshot,
  type AllaxAddonInfo,
  type AllaxCreditPack,
  type AllaxAddonCode,
} from '../../services/allax-billing-api';

const ADDON_ICONS: Record<AllaxAddonCode, React.ReactNode> = {
  AI_AGENTS: <Zap size={16} className="text-blue-500" />,
  ARTISAN_RENO: <Building2 size={16} className="text-amber-500" />,
  SOCIAL_AGENT: <Megaphone size={16} className="text-pink-500" />,
};

export const BillingPlans: React.FC = () => {
  const { error: showError, success } = useToast();
  const [current, setCurrent] = useState<AllaxCurrentPlan | null>(null);
  const [usage, setUsage] = useState<AllaxUsageSnapshot | null>(null);
  const [addons, setAddons] = useState<AllaxAddonInfo[]>([]);
  const [packs, setPacks] = useState<AllaxCreditPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'yearly'>('monthly');

  const reload = async () => {
    setLoading(true);
    try {
      const [c, u, a, p] = await Promise.all([
        allaxBillingApi.getCurrentPlan(),
        allaxBillingApi.getUsage(),
        allaxBillingApi.listAddons(),
        allaxBillingApi.listCreditPacks(),
      ]);
      setCurrent(c);
      setUsage(u);
      setAddons(a);
      setPacks(p);
      if (c.interval) {
        setBillingInterval(c.interval);
      }
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(); }, []);

  const handleCheckout = async (withTrial = false) => {
    setBusy(true);
    try {
      const r = await allaxBillingApi.createCheckout([], withTrial, billingInterval);
      window.location.href = r.url;
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
      setBusy(false);
    }
  };

  const handleToggleAddon = async (addon: AllaxAddonCode) => {
    const isActive = current?.addons.includes(addon);
    setBusy(true);
    try {
      if (isActive) {
        await allaxBillingApi.removeAddon(addon);
        success(`Add-on ${addon} désactivé`);
      } else {
        await allaxBillingApi.addAddon(addon);
        success(`Add-on ${addon} activé`);
      }
      await reload();
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePurchaseCredits = async (packIndex: number) => {
    setBusy(true);
    try {
      const r = await allaxBillingApi.purchaseCredits(packIndex);
      window.location.href = r.url;
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!confirm("Annuler l'abonnement à la fin du cycle courant ?")) return;
    setBusy(true);
    try {
      await allaxBillingApi.cancel();
      success('Annulation prévue à la fin du cycle');
      await reload();
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async () => {
    setBusy(true);
    try {
      await allaxBillingApi.resume();
      success('Abonnement réactivé');
      await reload();
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Card><div className="text-sm text-slate-500">Chargement...</div></Card>
      </div>
    );
  }

  const isSubscribed = current && current.plan !== 'NONE';
  const isYearlyActive = isSubscribed && current.interval === 'yearly';
  
  const planPrice = isSubscribed 
    ? (isYearlyActive ? current.info.priceYearlyEur : current.info.priceMonthlyEur)
    : 0;
  
  const addonsTotal = isSubscribed
    ? current.addonInfos.reduce((s, a) => s + (isYearlyActive ? a.priceYearlyEur : a.priceMonthlyEur), 0)
    : 0;

  const totalCost = planPrice + addonsTotal;
  const periodLabel = isYearlyActive ? '/an' : '/mois';

  return (
    <div className="space-y-4 pb-12">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <CreditCard size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Allax Billing
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Abonnement CRM Base + add-ons à la carte + crédits data
              </p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">

      {/* ── Plan actuel ─────────────────────────────────────────── */}
      {isSubscribed ? (
        <Card>
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">Plan actuel</div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-xl font-bold">{current.info.label}</span>
                <span className="text-sm text-slate-500">
                  €{planPrice.toFixed(2)}{periodLabel} ({current.interval === 'yearly' ? 'facturation annuelle' : 'facturation mensuelle'})
                </span>
              </div>
              {current.currentPeriodEnd && (
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Cycle jusqu'au {new Date(current.currentPeriodEnd).toLocaleDateString('fr-FR')}
                  {current.cancelAtPeriodEnd && (
                    <span className="ml-2 text-amber-600 font-bold">• Annulation prévue</span>
                  )}
                </div>
              )}
              {current.addons.length > 0 && (
                <div className="text-xs text-slate-500 mt-1">
                  + {current.addonInfos.map(a => a.label).join(', ')} = <strong>€{totalCost.toFixed(2)}{periodLabel}</strong> total
                </div>
              )}
            </div>
            <div className="flex gap-2">
              {current.cancelAtPeriodEnd ? (
                <Button onClick={handleResume} variant="outline" isLoading={busy}>
                  <RefreshCw size={12} className="mr-1" /> Reprendre
                </Button>
              ) : (
                <Button onClick={handleCancel} variant="outline" isLoading={busy}>
                  Annuler
                </Button>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">Périodicité de facturation</div>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    onClick={() => setBillingInterval('monthly')}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-all ${
                      billingInterval === 'monthly'
                        ? 'bg-slate-900 text-white border-slate-950 dark:bg-slate-100 dark:text-slate-900'
                        : 'bg-transparent text-slate-600 border-slate-200 dark:text-slate-400 dark:border-slate-800'
                    }`}
                  >
                    Mensuel
                  </button>
                  <button
                    onClick={() => setBillingInterval('yearly')}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 ${
                      billingInterval === 'yearly'
                        ? 'bg-blue-600 text-white border-blue-700'
                        : 'bg-transparent text-slate-600 border-slate-200 dark:text-slate-400 dark:border-slate-850'
                    }`}
                  >
                    Annuel
                    <span className="text-[9px] font-bold bg-white text-blue-600 px-1 py-0.5 rounded">2 mois offerts !</span>
                  </button>
                </div>
              </div>
            </div>
            
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">Pas d'abonnement actif</div>
                <div className="text-xl font-bold mt-1">CRM Base</div>
                <div className="text-xs text-slate-500 mt-1">
                  {billingInterval === 'yearly' ? '€49.00 HT / an (soit €4.08/mois)' : '€4.90 HT / mois'}{' '}
                  — tout est à l'usage (€0.02 HT/lead Pro, €0.25 HT/lead Max)
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={() => handleCheckout(true)} variant="outline" isLoading={busy}>
                  <CheckCircle2 size={14} className="mr-1" /> Essai 14j
                </Button>
                <Button onClick={() => handleCheckout(false)} isLoading={busy}>
                  <CreditCard size={14} className="mr-1" /> S'abonner
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ── Add-ons ─────────────────────────────────────────────── */}
      <div>
        <h2 className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2">Add-ons</h2>
        <div className="grid md:grid-cols-3 gap-3">
          {addons.map(addon => {
            const isActive = current?.addons.includes(addon.code) ?? false;
            const price = isYearlyActive
              ? addon.priceYearlyEur
              : (isSubscribed ? addon.priceMonthlyEur : (billingInterval === 'yearly' ? addon.priceYearlyEur : addon.priceMonthlyEur));
            const period = isYearlyActive || (!isSubscribed && billingInterval === 'yearly') ? '/an' : '/mois';
            return (
              <Card key={addon.code} className={isActive ? 'border-l-4 border-l-blue-500' : ''}>
                <div className="flex flex-col h-full">
                  <div className="flex items-center gap-2 mb-2">
                    {ADDON_ICONS[addon.code]}
                    <div className="flex-1">
                      <h3 className="text-sm font-bold">{addon.label}</h3>
                      <p className="text-[10px] text-slate-500">{addon.description}</p>
                    </div>
                    {isActive && (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                        Actif
                      </span>
                    )}
                  </div>
                  <div className="text-lg font-bold mb-2">
                    €{price.toFixed(2)}<span className="text-xs text-slate-500 font-normal">{period}</span>
                  </div>
                  <ul className="text-xs space-y-1 flex-1 mb-3">
                    {addon.features.map((f, i) => (
                      <li key={i} className="flex gap-1.5 items-start">
                        <CheckCircle2 size={10} className="text-emerald-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    onClick={() => handleToggleAddon(addon.code)}
                    variant={isActive ? 'outline' : 'primary'}
                    className="w-full"
                    isLoading={busy}
                    disabled={!isSubscribed}
                  >
                    {isActive ? (
                      <><Minus size={12} className="mr-1" /> Désactiver</>
                    ) : (
                      <><Plus size={12} className="mr-1" /> Activer</>
                    )}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* ── Crédits Data ────────────────────────────────────────── */}
      {isSubscribed && current.credits && (
        <div>
          <h2 className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2">Crédits Data</h2>
          <div className="flex items-center gap-4 mb-3">
            <div className="border-l-4 border-l-primary-500">
              <Card noPadding className="border-l-0 rounded-l-none">
                <div className="py-1.5 px-2">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Crédits restants</p>
                  <h3 className="text-sm font-black">{current.credits.remaining.toLocaleString('fr')}</h3>
                  <p className="text-[9px] text-slate-400">{current.credits.used.toLocaleString('fr')} utilisés / {current.credits.total.toLocaleString('fr')} total</p>
                </div>
              </Card>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            {packs.map((pack, idx) => (
              <Card key={idx}>
                <div className="flex flex-col h-full">
                  <div className="flex items-center gap-2 mb-2">
                    <Coins size={14} className={pack.dataTier === 'MAX' ? 'text-amber-500' : 'text-blue-500'} />
                    <div>
                      <h3 className="text-sm font-bold">{pack.label}</h3>
                      <p className="text-[10px] text-slate-500">{pack.credits.toLocaleString('fr')} crédits</p>
                    </div>
                  </div>
                  <div className="text-lg font-bold mb-1">
                    €{pack.priceEur}<span className="text-xs text-slate-500 font-normal"> one-shot</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mb-3">€{pack.perCreditEur.toFixed(3)}/crédit</p>
                  <Button onClick={() => handlePurchaseCredits(idx)} className="w-full" isLoading={busy}>
                    <ShoppingCart size={12} className="mr-1" /> Acheter
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ── Usage ────────────────────────────────────────────────── */}
      {usage && (
        <div>
          <h2 className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2">Usage du cycle</h2>
          <Card>
            <div className="grid sm:grid-cols-2 gap-4">
            <UsageBar
              label="Contacts Standard"
              used={usage.used.standardLeads}
              overage={usage.overage.standardLeads}
            />
            <UsageBar
              label="Contacts Max"
              used={usage.used.maxLeads}
              overage={usage.overage.maxLeads}
            />
            </div>
            {usage.overage.totalEur > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                <AlertTriangle size={12} />
                <span>Overage : <strong>€{usage.overage.totalEur.toFixed(2)}</strong> — facturé en fin de cycle.</span>
              </div>
            )}
          </Card>
        </div>
      )}

      </div>
    </div>
  );
};

const UsageBar: React.FC<{
  label: string;
  used: number;
  overage: number;
}> = ({ label, used, overage }) => {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm mb-1">
        <span className="font-bold">{label}</span>
        <span className="font-mono text-xs text-slate-500">
          {used.toLocaleString('fr')} consommés
        </span>
      </div>
      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
        <div className="h-full bg-blue-500 transition-all" style={{ width: used > 0 ? '100%' : '0%' }} />
      </div>
      {overage > 0 && (
        <div className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
          {overage.toLocaleString('fr')} crédits déduits
        </div>
      )}
    </div>
  );
};
