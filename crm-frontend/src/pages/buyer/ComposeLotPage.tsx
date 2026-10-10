import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShoppingCart, ArrowLeft, ExternalLink } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { buyerApi } from '@/services/buyer-api';

interface LocationState {
  artisanIds: string[];
  metier: string;
  department: string;
}

export function ComposeLotPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { error: showError } = useToast();
  const state = location.state as LocationState | null;
  const [label, setLabel] = useState('');
  const [unitPrice, setUnitPrice] = useState(15);
  const [busy, setBusy] = useState(false);

  if (!state || !state.artisanIds || state.artisanIds.length === 0) {
    return (
      <div className="p-6">
        <Card>
          <div className="flex flex-col items-center py-16 text-center">
            <p className="text-sm text-slate-500 mb-4">Aucun artisan sélectionné.</p>
            <Button onClick={() => navigate('/buyer/catalog')}>Retour au catalogue</Button>
          </div>
        </Card>
      </div>
    );
  }

  const { artisanIds, metier, department } = state;
  const total = (artisanIds.length * unitPrice).toFixed(2);

  async function handleBuy() {
    setBusy(true);
    try {
      const criteria: Record<string, string> = {};
      if (metier) criteria.metier = metier;
      if (department) criteria.department = department;

      const base = window.location.origin;
      const res = await buyerApi.createLot(
        { label, unitPrice, criteria },
        `${base}/#/buyer/lots?paid=1`,
        `${base}/#/buyer/lots?canceled=1`,
      );
      window.location.href = res.checkoutUrl;
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message || 'Erreur lors de la création du lot');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 pb-12">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <ShoppingCart size={16} className="text-indigo-500" />
            <div>
              <h1 className="text-sm font-bold text-indigo-600 dark:text-indigo-400 leading-tight">Composer un lot</h1>
              <p className="text-[10px] text-indigo-600/70 dark:text-indigo-400/70">{artisanIds.length} artisan{artisanIds.length > 1 ? 's' : ''} sélectionné{artisanIds.length > 1 ? 's' : ''}</p>
            </div>
          </div>
        }
      />

      <div className="max-w-2xl mx-auto px-4 w-full mt-4 space-y-4">
        <Card>
          <div className="p-4 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wide">Nom du lot</label>
              <input
                value={label}
                onChange={e => setLabel(e.target.value)}
                placeholder="Ex: Plombiers Paris 75"
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wide">Prix unitaire par contact (€)</label>
              <input
                type="number"
                min={1}
                step={0.5}
                value={unitPrice}
                onChange={e => setUnitPrice(Number(e.target.value))}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
              />
            </div>

            <div className="p-4 bg-slate-50 rounded-xl space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">{artisanIds.length} contact{artisanIds.length > 1 ? 's' : ''}</span>
                <span className="text-slate-800">{artisanIds.length} × {unitPrice.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between text-base font-bold border-t border-slate-200 pt-2">
                <span className="text-slate-700">Total</span>
                <span className="text-indigo-600">{total} €</span>
              </div>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => navigate('/buyer/catalog')}>
                <ArrowLeft size={14} />
                Retour
              </Button>
              <Button onClick={handleBuy} disabled={!label || busy} isLoading={busy}>
                <ExternalLink size={14} />
                Payer sur Stripe
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
