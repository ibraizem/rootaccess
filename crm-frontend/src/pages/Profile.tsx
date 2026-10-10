import React, { useState, useEffect } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { Modal } from '../components/ui/Modal';
import { User as UserIcon, Lock, Smartphone, Check, AlertCircle, Eye, EyeOff, Loader2, Building2, Upload } from 'lucide-react';
import { User } from '../types';
import { PageHeader } from '../components/PageHeader';
import api, { Workspace } from '../services/api';
import { useAuth } from '../hooks/useAuth';

interface ProfileProps {
    user: User | null;
}

export const Profile: React.FC<ProfileProps> = ({ user }) => {
    const { refreshAuth } = useAuth();
    const [name, setName] = useState(user?.name || '');
    const [isLoading, setIsLoading] = useState(false);
    const { success, error: toastError } = useToast();

    // Password change states
    const [isPassModalOpen, setIsPassModalOpen] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passError, setPassError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [isPassLoading, setIsPassLoading] = useState(false);

    // Workspace states
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [wsName, setWsName] = useState('');
    const [wsLogo, setWsLogo] = useState('');
    const [isWsLoading, setIsWsLoading] = useState(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    // Mettre à jour le state si l'user change (chargement initial)
    useEffect(() => {
        if (user) {
            setName(user.name || '');
        }
        fetchWorkspace();
    }, [user]);

    const fetchWorkspace = async () => {
        try {
            const data = await api.getWorkspace();
            setWorkspace(data);
            setWsName(data.name);
            setWsLogo(data.logo || '');
        } catch (error) {
            console.error("Failed to fetch workspace", error);
        }
    };

    const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            toastError("Le logo est trop lourd (max 2MB).");
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setWsLogo(reader.result as string);
        };
        reader.readAsDataURL(file);
    };

    const handleSaveWorkspace = async () => {
        setIsWsLoading(true);
        try {
            await api.updateWorkspace({
                name: wsName,
                logo: wsLogo
            });
            
            // Re-fetch to confirm and update UI
            await fetchWorkspace();
            
            // CRITICAL: Refresh auth to update global workspace data (logo in sidebar, etc)
            await refreshAuth();
            
            success('Espace de travail mis à jour avec succès.');
        } catch (error) {
            console.error("Update workspace error", error);
            toastError("Erreur lors de la mise à jour de l'espace de travail.");
        } finally {
            setIsWsLoading(false);
        }
    };

    const handleSave = async () => {
        if (!user) return;
        setIsLoading(true);

        try {
            await api.updateUser(user.id, {
                // On sépare le nom en prénom/nom pour l'API
                firstName: name.split(' ')[0],
                lastName: name.split(' ').slice(1).join(' '),
            });

            // Rafraîchir l'état global pour mettre à jour le header/sidebar
            await refreshAuth();

            success('Profil mis à jour avec succès.');
        } catch (error) {
            console.error('Update error', error);
            toastError("Erreur lors de la mise à jour.");
        } finally {
            setIsLoading(false);
        }
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;
        setPassError(null);

        if (newPassword.length < 8) {
            setPassError("Le mot de passe doit faire au moins 8 caractères.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setPassError("Les mots de passe ne correspondent pas.");
            return;
        }

        setIsPassLoading(true);
        try {
            await api.updateUser(user.id, { password: newPassword });
            setIsPassModalOpen(false);
            setNewPassword('');
            setConfirmPassword('');
            success('Mot de passe modifié avec succès.');
        } catch (error) {
            setPassError("Erreur lors de la modification du mot de passe.");
        } finally {
            setIsPassLoading(false);
        }
    };

    return (
        <div className="w-full space-y-4 animate-fadeIn pb-12">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <UserIcon size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Mon Profil
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                                Gérez vos informations personnelles et sécurité
                            </p>
                        </div>
                    </div>
                }
            />

            <div className="max-w-7xl mx-auto px-4 py-2 space-y-4 mt-6">

                <div className="max-w-4xl">
                    <Card className="p-6">
                        <div className="flex items-center gap-6 mb-8">
                            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center text-2xl font-black text-white border-4 border-white dark:border-slate-800 shadow-xl uppercase transition-all transform hover:scale-105">
                                {name ? name[0] : user?.email?.[0]}
                            </div>
                            <div>
                                <h2 className="text-base font-black text-slate-900 dark:text-white mb-1 transition-colors">{name || 'Utilisateur'}</h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">{user?.email}</p>
                                <div className="mt-2.5 inline-flex items-center px-3 py-1 rounded-full text-[10px] font-black bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 border border-primary-200 dark:border-primary-900/50 uppercase tracking-[0.1em] transition-colors shadow-sm">
                                    {user?.role || 'User'}
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-6">
                                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800 transition-colors">
                                    <UserIcon size={16} className="text-primary-600 dark:text-primary-500" />
                                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest transition-colors">Informations Personnelles</h3>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest mb-2">Nom complet</label>
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/30 focus:border-primary-500 outline-none transition-all font-bold"
                                            placeholder="Votre nom"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest mb-2">Email professionnel</label>
                                        <input
                                            type="email"
                                            defaultValue={user?.email}
                                            disabled
                                            className="w-full border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs bg-slate-100 dark:bg-slate-900/50 text-slate-500 cursor-not-allowed transition-colors font-bold"
                                        />
                                        <p className="text-[10px] text-slate-500 mt-2 font-medium">L'adresse email ne peut pas être modifiée.</p>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-6">
                                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800 transition-colors">
                                    <Lock size={16} className="text-primary-600 dark:text-primary-500" />
                                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest transition-colors">Sécurité</h3>
                                </div>

                                <div className="space-y-3">
                                    <Button variant="outline" size="sm" className="w-full justify-start text-[11px] font-black uppercase py-2.5 rounded-xl border-slate-200 dark:border-slate-800" onClick={() => setIsPassModalOpen(true)}>
                                        <Lock size={14} className="mr-2" />
                                        Changer le mot de passe
                                    </Button>
                                    <Button variant="outline" size="sm" className="w-full justify-start text-[11px] font-black uppercase py-2.5 rounded-xl border-slate-200 dark:border-slate-800" disabled>
                                        <Smartphone size={14} className="mr-2" />
                                        Authentification 2FA (Bientôt)
                                    </Button>
                                </div>
                            </div>
                        </div>

                        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex justify-end transition-colors">
                            <Button variant="primary" size="sm" className="text-xs px-6 py-2.5 rounded-xl font-black uppercase tracking-widest shadow-lg shadow-primary-500/20" onClick={handleSave} isLoading={isLoading}>
                                Sauvegarder
                            </Button>
                        </div>
                    </Card>

                    {/* Section Espace de Travail - NEW REQUEST */}
                    <Card className="p-6 mt-8 overflow-hidden relative">
                        <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800 mb-8">
                            <Building2 size={16} className="text-primary-600 dark:text-primary-500" />
                            <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">Profil de l'Espace de Travail</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                            {/* Logo Upload */}
                            <div className="space-y-4">
                                <label className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Changer le logo</label>
                                <div className="flex items-start gap-6">
                                    <div 
                                        onClick={() => fileInputRef.current?.click()}
                                        className="w-32 h-32 rounded-2xl bg-slate-50 dark:bg-slate-950 border-2 border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center cursor-pointer hover:border-primary-500 hover:bg-primary-50/10 transition-all group overflow-hidden relative"
                                    >
                                        {wsLogo ? (
                                            <>
                                                <img src={wsLogo} alt="Logo preview" className="w-full h-full object-contain p-2" />
                                                <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity text-white">
                                                    <Upload size={20} className="mb-1" />
                                                    <span className="text-[10px] font-black uppercase">Modifier</span>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <Upload size={24} className="text-slate-300 group-hover:text-primary-500 mb-2 transition-colors" />
                                                <span className="text-[9px] font-black text-slate-400 group-hover:text-primary-600 transition-colors uppercase">Upload logo</span>
                                            </>
                                        )}
                                    </div>
                                    <div className="flex-1 space-y-2">
                                        <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Logo de l'organisation</p>
                                        <p className="text-[10px] text-slate-500 leading-relaxed">JPG, PNG ou GIF. Max 2MB.</p>
                                        <Button 
                                            variant="outline" 
                                            size="sm" 
                                            className="h-8 text-[9px] font-black uppercase rounded-lg px-4 border-slate-200 mt-2"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            Sélectionner un fichier
                                        </Button>
                                        <input 
                                            type="file" 
                                            ref={fileInputRef} 
                                            onChange={handleLogoChange} 
                                            className="hidden" 
                                            accept="image/png, image/jpeg, image/gif" 
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Info Fields */}
                            <div className="space-y-6">
                                <div>
                                    <label className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest mb-2">Nom de l'organisation</label>
                                    <input
                                        type="text"
                                        value={wsName}
                                        onChange={(e) => setWsName(e.target.value)}
                                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/30 focus:border-primary-500 outline-none transition-all font-bold"
                                        placeholder="ex: DevLink Corporate"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest mb-2">ID Espace de travail</label>
                                    <div className="relative group">
                                        <input
                                            type="text"
                                            value={workspace?.id || ''}
                                            disabled
                                            className="w-full border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs bg-slate-100 dark:bg-slate-900/50 text-slate-500 cursor-not-allowed transition-colors font-bold font-mono"
                                            placeholder="ex: corporate-workspace"
                                        />
                                        <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                            <Lock size={12} className="text-slate-300" />
                                        </div>
                                    </div>
                                    <p className="text-[10px] text-slate-500 mt-2 font-medium italic">L'identifiant technique ne peut pas être modifié.</p>
                                </div>
                            </div>
                        </div>

                        <div className="mt-12 pt-6 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                            <Button 
                                variant="primary" 
                                size="sm" 
                                className="text-xs px-8 py-3 rounded-xl font-black uppercase tracking-widest bg-slate-950 hover:bg-black text-white shadow-xl" 
                                onClick={handleSaveWorkspace} 
                                isLoading={isWsLoading}
                            >
                                Mettre à jour le Workspace
                            </Button>
                        </div>
                    </Card>
                </div>

                {/* Modal de changement de mot de passe */}
                <Modal
                    isOpen={isPassModalOpen}
                    onClose={() => setIsPassModalOpen(false)}
                    title="Changer le mot de passe"
                    maxWidth="max-w-md"
                >
                    <form onSubmit={handlePasswordChange} className="space-y-3">
                        {passError && (
                            <div className="p-2 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-[10px] rounded border border-red-100 dark:border-red-900/50 flex items-center gap-1.5">
                                <AlertCircle size={12} />
                                {passError}
                            </div>
                        )}

                        <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase">Nouveau mot de passe</label>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md p-1.5 text-[11px] text-slate-900 dark:text-slate-200 focus:ring-2 focus:ring-primary-500 outline-none transition-colors pr-8"
                                    placeholder="Min. 8 caractères"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                                >
                                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase">Confirmer le mot de passe</label>
                            <input
                                type={showPassword ? "text" : "password"}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md p-1.5 text-[11px] text-slate-900 dark:text-slate-200 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                                placeholder="Répétez le mot de passe"
                                required
                            />
                        </div>

                        <div className="pt-2 flex gap-2">
                            <Button type="button" variant="ghost" size="sm" className="flex-1 text-[10px]" onClick={() => setIsPassModalOpen(false)}>
                                Annuler
                            </Button>
                            <Button type="submit" size="sm" className="flex-1 text-[10px]" isLoading={isPassLoading}>
                                Confirmer
                            </Button>
                        </div>
                    </form>
                </Modal>
            </div>
        </div>
    );
};