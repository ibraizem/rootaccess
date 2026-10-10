import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Plug, Plus, Zap, Trash2, ToggleLeft, ToggleRight, Loader2, X, Check } from 'lucide-react';
import { socialApi } from '../../services/social-api';
import { useToast } from '../../components/ui/Toast';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.04 } } };
const item = { hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } };

export const SocialPlugs: React.FC = () => {
  const { success, error: toastError } = useToast();
  const [plugs, setPlugs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', trigger: 'Manuel', platform: '' });

  useEffect(() => { loadPlugs(); }, []);

  const loadPlugs = useCallback(async () => {
    setLoading(true);
    try { setPlugs(await socialApi.getPlugs()); }
    catch (e) { console.error(e); } finally { setLoading(false); }
  }, []);

  const handleCreate = async () => {
    if (!form.name.trim()) { toastError('Le nom de la règle est requis'); return; }
    try {
      await socialApi.createPlug(form);
      success('Règle créée');
      setShowForm(false);
      setForm({ name: '', description: '', trigger: 'Manuel', platform: '' });
      loadPlugs();
    } catch (e) { toastError('Erreur lors de la création'); }
  };

  const handleToggle = async (plug: any) => {
    const next = !plug.active;
    setPlugs(prev => prev.map(p => p.id === plug.id ? { ...p, active: next } : p));
    try {
      await socialApi.togglePlug(plug.id, next);
      success(next ? 'Règle activée' : 'Règle désactivée');
    } catch (e) { toastError('Erreur lors du basculement'); loadPlugs(); }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Supprimer cette règle ?')) return;
    try {
      await socialApi.deletePlug(id);
      setPlugs(prev => prev.filter(p => p.id !== id));
      success('Règle supprimée');
    } catch (e) { toastError('Erreur lors de la suppression'); }
  };

  return (
    <div className="space-y-4 pb-12">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Plug size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Automations
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Créez des règles d'automatisation pour vos publications
              </p>
            </div>
          </div>
        }
        right={
          <Button variant="primary" size="sm" onClick={() => setShowForm(true)}>
            <Plus size={14} className="mr-1" /> Nouvelle règle
          </Button>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-slate-400" /></div>
      ) : plugs.length === 0 ? (
        <motion.div variants={item}>
          <Card className="text-center py-16">
            <Plug size={48} className="mx-auto text-slate-400 mb-4" />
            <p className="text-slate-500 dark:text-slate-400 mb-4">Aucune règle d'automatisation</p>
            <button onClick={() => setShowForm(true)} className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all text-sm font-medium">Créer une règle</button>
          </Card>
        </motion.div>
      ) : (
        <motion.div variants={item} className="space-y-3">
          {plugs.map((plug) => (
            <Card key={plug.id} className="hover:shadow-md transition-all duration-300">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-4">
                  <div className={`p-2.5 rounded-xl ${plug.active ? 'bg-blue-500/20 text-blue-500' : 'bg-slate-500/10 text-slate-400'}`}>
                    <Zap size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{plug.name}</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{plug.description}</p>
                    <div className="flex items-center gap-3 mt-3">
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Déclencheur :</span>
                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300">{plug.trigger}</span>
                      {plug.platform && (
                        <>
                          <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Plateformes :</span>
                          {plug.platform.split(',').map((p: string) => (
                            <span key={p.trim()} className="px-2 py-0.5 rounded-md text-xs font-medium bg-gradient-to-r from-blue-500/20 to-indigo-500/20 text-blue-600 dark:text-blue-400 capitalize">{p.trim()}</span>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleToggle(plug)} className="p-2 text-slate-400 hover:text-blue-500 transition-colors rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                    {plug.active ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                  </button>
                  <button onClick={() => handleDelete(plug.id)} className="p-2 text-slate-400 hover:text-red-500 transition-colors rounded-lg hover:bg-red-500/10">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </motion.div>
      )}
      </motion.div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowForm(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 w-full max-w-md mx-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Nouvelle règle</h3>
              <button onClick={() => setShowForm(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X size={16} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Nom</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Syndication Blog" className="w-full p-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Description</label>
                <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Ex: Publie les articles RSS" className="w-full p-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Déclencheur</label>
                <select value={form.trigger} onChange={e => setForm(f => ({ ...f, trigger: e.target.value }))} className="w-full p-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500">
                  <option value="Manuel">Manuel</option>
                  <option value="Nouvel article RSS">Nouvel article RSS</option>
                  <option value="Email envoyé">Email envoyé</option>
                  <option value="Programmé">Programmé</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>Annuler</Button>
                <Button variant="primary" size="sm" onClick={handleCreate}><Check size={14} className="mr-1" /> Créer</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SocialPlugs;
