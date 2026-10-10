import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Package, Download, Loader2, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { buyerApi, BuyerLot } from '@/services/buyer-api';

const host = globalThis.location?.hostname || 'localhost';
const DOWNLOAD_BASE = import.meta.env.VITE_API_URL || `http://${host}:3001/api`;

const statusConfig: Record<string, { label: string; icon: typeof CheckCircle; className: string }> = {
  PAID: { label: 'Payé', icon: CheckCircle, className: 'text-indigo-600 bg-indigo-50' },
  PENDING: { label: 'En attente', icon: Clock, className: 'text-amber-600 bg-amber-50' },
  CANCELLED: { label: 'Annulé', icon: XCircle, className: 'text-red-600 bg-red-50' },
};

export function MyLotsPage() {
  const { success, error: showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [lots, setLots] = useState<BuyerLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('paid') === '1') {
      success('Paiement réussi ! Votre lot est disponible en téléchargement.');
      searchParams.delete('paid');
      setSearchParams(searchParams, { replace: true });
    } else if (searchParams.get('canceled') === '1') {
      showError('Paiement annulé. Vous pouvez réessayer.');
      searchParams.delete('canceled');
      setSearchParams(searchParams, { replace: true });
    }
  }, []);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await buyerApi.myLots();
      setLots(data);
    } catch (e: any) {
      setError(e?.response?.data?.message || e.message || 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4 pb-12">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Package size={16} className="text-indigo-500" />
            <div>
              <h1 className="text-sm font-bold text-indigo-600 dark:text-indigo-400 leading-tight">Mes lots</h1>
              <p className="text-[10px] text-indigo-600 dark:text-indigo-400">Consultez et téléchargez vos achats</p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        {error && <ErrorState error={new Error(error)} onRetry={load} />}

        {loading && (
          <Card>
            <div className="flex items-center justify-center py-16">
              <Loader2 className="animate-spin text-indigo-500" size={24} />
            </div>
          </Card>
        )}

        {!loading && !error && lots.length === 0 && (
          <Card>
            <div className="flex flex-col items-center py-16 text-center">
              <Package size={32} className="text-slate-300 mb-3" />
              <p className="text-sm text-slate-500 mb-4">Aucun lot pour le moment.</p>
              <Button onClick={() => navigate('/buyer/catalog')}>Parcourir le catalogue</Button>
            </div>
          </Card>
        )}

        {!loading && !error && lots.length > 0 && (
          <div className="grid gap-3">
            {lots.map(lot => {
              const cfg = statusConfig[lot.paymentStatus] || statusConfig.PENDING;
              const Icon = cfg.icon;
              return (
                <Card key={lot.id}>
                  <div className="p-4 flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-bold text-slate-800 truncate">{lot.label}</h3>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${cfg.className}`}>
                          <Icon size={10} />
                          {cfg.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {lot.artisanCount} contact{lot.artisanCount > 1 ? 's' : ''} · {lot.priceTotal.toFixed(2)} € ·{' '}
                        {new Date(lot.createdAt).toLocaleDateString('fr-FR')}
                      </p>
                    </div>

                    {lot.paymentStatus === 'PAID' && (
                      <a
                        href={`${DOWNLOAD_BASE}/buyer/lots/${lot.id}/download`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                      >
                        <Download size={14} />
                        CSV
                      </a>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
