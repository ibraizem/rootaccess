import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import {
    User as UserIcon,
    Lock,
    Settings,
    Mail,
    Phone,
    Building2,
    ShieldCheck,
    Eye,
    EyeOff,
    Save,
    Loader2,
    CheckCircle2,
    AlertCircle,
    X,
    CreditCard,
    Briefcase
} from 'lucide-react';
import { Drawer } from './ui/Drawer';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { User, UserRole, isAdmin, isSuperAdmin } from '../types';
import api from '../services/api';
import { useToast } from './ui/Toast';
import { cn } from '../lib/utils';
import { StatusBadge } from './ui/StatusBadge';

interface UserAccountDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user: User | null;
    currentUser: User | null;
    onUpdate?: () => void;
}

type TabType = 'infos' | 'security' | 'account';

/**
 * Composant interne pour le contenu du Drawer (Lazy Loading)
 * Permet d'éviter d'initialiser les formulaires et états si le Drawer est fermé.
 */
const UserAccountDrawerContent: React.FC<{
    user: User | null;
    currentUser: User | null;
    onUpdate?: () => void;
    onClose: () => void;
}> = ({ user, currentUser, onUpdate, onClose }) => {
    const { success, error: showError } = useToast();
    const [activeTab, setActiveTab] = useState<TabType>('infos');
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    // Formulaire Infos Personnelles
    const {
        register: registerInfos,
        handleSubmit: handleSubmitInfos,
        reset: resetInfos,
        formState: { errors: errorsInfos }
    } = useForm({
        defaultValues: {
            name: user?.name || '',
            email: user?.email || '',
            phone: (user as any)?.phone || ''
        }
    });

    // Formulaire Sécurité (Password)
    const {
        register: registerPass,
        handleSubmit: handleSubmitPass,
        reset: resetPass,
        watch: watchPass,
        formState: { errors: errorsPass }
    } = useForm({
        defaultValues: {
            password: '',
            confirmPassword: ''
        }
    });

    // Formulaire Compte (Admin only fields)
    const {
        register: registerAccount,
        handleSubmit: handleSubmitAccount,
        reset: resetAccount,
        watch: watchAccount,
        formState: { errors: errorsAccount }
    } = useForm({
        defaultValues: {
            role: user?.role || 'AGENT',
            managerId: (user as any)?.managerId || ''
        }
    });

    // Reset forms when user changes
    useEffect(() => {
        if (user) {
            resetInfos({
                name: user.name || '',
                email: user.email || '',
                phone: (user as any).phone || ''
            });
            resetAccount({
                role: user.role || 'AGENT',
                managerId: (user as any).managerId || ''
            });
            resetPass({
                password: '',
                confirmPassword: ''
            });
        }
    }, [user, resetInfos, resetAccount, resetPass]);

    // Vérification des droits d'accès
    // On attend que currentUser soit là pour décider
    if (!currentUser) {
        return (
            <div className="flex items-center justify-center h-full">
                <Loader2 size={24} className="animate-spin text-blue-500" />
            </div>
        );
    }

    const isAuthorized = isAdmin(currentUser) || isSuperAdmin(currentUser) || (user && currentUser && user.id === currentUser.id);

    if (!isAuthorized) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-4">
                <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-full text-red-600 dark:text-red-400">
                    <ShieldCheck size={48} />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Accès restreint</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    Vous n'avez pas les autorisations nécessaires pour modifier ce compte. Veuillez contacter votre administrateur.
                </p>
                <Button onClick={onClose} variant="secondary">Fermer</Button>
            </div>
        );
    }

    const onSaveInfos = async (data: any) => {
        if (!user) return;
        setIsLoading(true);
        try {
            const nameParts = data.name.trim().split(' ');
            const firstName = nameParts[0];
            const lastName = nameParts.slice(1).join(' ');

            await api.updateUser(user.id, {
                firstName,
                lastName,
                email: data.email,
                phone: data.phone
            });
            success("Informations mises à jour avec succès.");
            api.createNotification({ title: 'Profil mis à jour', message: `Les informations de ${user.name || user.email} ont été mises à jour.`, type: 'info' }).catch(() => { });
            if (onUpdate) onUpdate();
        } catch (err: any) {
            showError(err.response?.data?.message || "Erreur lors de la mise à jour.");
        } finally {
            setIsLoading(false);
        }
    };

    const onSavePassword = async (data: any) => {
        if (!user) return;
        if (data.password !== data.confirmPassword) {
            showError("Les mots de passe ne correspondent pas.");
            return;
        }
        setIsLoading(true);
        try {
            await api.updateUser(user.id, { password: data.password });
            success("Mot de passe modifié avec succès.");
            api.createNotification({ title: 'Mot de passe modifié', message: `Le mot de passe de ${user.name || user.email} a été modifié manuellement.`, type: 'info' }).catch(() => { });
            resetPass();
        } catch (err: any) {
            showError(err.response?.data?.message || "Erreur lors du changement de mot de passe.");
        } finally {
            setIsLoading(false);
        }
    };

    const onSaveAccount = async (data: any) => {
        if (!user) return;
        setIsLoading(true);
        try {
            await api.updateUser(user.id, {
                role: data.role as any,
                managerId: data.managerId || null
            });
            success("Paramètres du compte mis à jour.");
            api.createNotification({ title: 'Rôle / Manager mis à jour', message: `Les paramètres du compte de ${user.name || user.email} ont été modifiés.`, type: 'info' }).catch(() => { });
            if (onUpdate) onUpdate();
        } catch (err: any) {
            showError(err.response?.data?.message || "Erreur lors de la mise à jour du compte.");
        } finally {
            setIsLoading(false);
        }
    };

    const tabs = [
        { id: 'infos', label: 'Informations', icon: UserIcon },
        { id: 'security', label: 'Sécurité', icon: Lock },
        // Masquer l'onglet compte pour SUPER_ADMIN et PARTNER
        ...(user?.role !== 'SUPER_ADMIN' && user?.role !== 'PARTNER' ? [{ id: 'account', label: 'Compte', icon: Settings }] : [])
    ];

    return (
        <div className="flex flex-col h-full">
            {/* Header Profile Summary */}
            <div className="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl mb-6 border border-slate-200 dark:border-slate-800 transition-colors">
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-xl font-black text-white shadow-lg shadow-blue-500/20 uppercase">
                    {user?.name ? user.name[0] : user?.email ? user.email[0] : '?'}
                </div>
                <div className="flex-1">
                    <h4 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                        {user?.name || 'Inconnu'}
                    </h4>
                    <p className="text-xs text-slate-500 font-medium">{user?.email}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusBadge status={user?.role || 'AGENT'} size="sm" />
                        {user?.workspace?.name && (
                            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-600 dark:text-violet-400 text-[9px] font-black uppercase ring-1 ring-violet-500/20">
                                <Building2 size={10} />
                                {user.workspace.name}
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* Tabs Navigation */}
            <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-6 transition-colors">
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as TabType)}
                            className={cn(
                                "flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-lg transition-all",
                                activeTab === tab.id
                                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                                    : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                            )}
                        >
                            <Icon size={14} />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto pr-1">
                {activeTab === 'infos' && (
                    <form onSubmit={handleSubmitInfos(onSaveInfos)} className="space-y-6 animate-fadeIn">
                        <div className="space-y-4">
                            <Input
                                label="Nom Complet"
                                placeholder="Prénom Nom"
                                {...registerInfos('name', { required: "Ce champ est requis" })}
                                error={errorsInfos.name?.message}
                            />
                            <Input
                                label="Adresse Email"
                                type="email"
                                placeholder="email@exemple.com"
                                {...registerInfos('email', { required: "L'email est requis" })}
                                error={errorsInfos.email?.message}
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    label="Téléphone"
                                    placeholder="+33..."
                                    {...registerInfos('phone')}
                                    error={(errorsInfos as any).phone?.message}
                                />
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Entreprise / Filiale
                                    </label>
                                    <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-500 dark:text-slate-400 cursor-not-allowed">
                                        {user?.workspace?.name || 'Non défini'}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="pt-4 mt-6 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                            <Button
                                type="submit"
                                isLoading={isLoading}
                                className="font-bold uppercase tracking-wider text-[10px] px-6 min-w-[180px]"
                            >
                                {!isLoading && <Save size={14} className="mr-2" />}
                                {isLoading ? "Sauvegarde..." : "Sauvegarder les infos"}
                            </Button>
                        </div>
                    </form>
                )}

                {activeTab === 'security' && (
                    <form onSubmit={handleSubmitPass(onSavePassword)} className="space-y-6 animate-fadeIn">
                        <div className="p-4 bg-amber-50 dark:bg-amber-900/10 rounded-xl border border-amber-200 dark:border-amber-900/30 flex gap-3 mb-2">
                            <ShieldCheck className="text-amber-600 dark:text-amber-500 shrink-0" size={20} />
                            <div className="space-y-1">
                                <h5 className="text-[11px] font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wider">Sécurité du compte</h5>
                                <p className="text-[10px] text-amber-700/80 dark:text-amber-400/70 leading-relaxed font-medium">
                                    Veuillez définir un mot de passe robuste (min. 8 caractères, un chiffre et un caractère spécial).
                                </p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="relative">
                                <Input
                                    label="Nouveau mot de passe"
                                    type={showPassword ? "text" : "password"}
                                    placeholder="Min. 8 caractères"
                                    {...registerPass('password', {
                                        required: "Le mot de passe est requis",
                                        minLength: { value: 8, message: "8 caractères minimum" }
                                    })}
                                    error={errorsPass.password?.message}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-[32px] text-slate-400 hover:text-slate-600 transition-colors"
                                >
                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                            <Input
                                label="Confirmer le mot de passe"
                                type={showPassword ? "text" : "password"}
                                placeholder="Répétez le mot de passe"
                                {...registerPass('confirmPassword', {
                                    required: "La confirmation est requise",
                                    validate: (val: string) => {
                                        if (watchPass('password') !== val) {
                                            return "Les mots de passe ne correspondent pas";
                                        }
                                    }
                                })}
                                error={errorsPass.confirmPassword?.message}
                            />
                        </div>
                        <div className="pt-4 mt-6 border-t border-slate-100 dark:border-slate-800 flex justify-end transition-colors">
                            <Button type="submit" variant="primary" isLoading={isLoading} className="font-bold uppercase tracking-wider text-[10px] px-6">
                                <Lock size={14} className="mr-2" />
                                Modifier le mot de passe
                            </Button>
                        </div>
                    </form>
                )}

                {activeTab === 'account' && (
                    <form onSubmit={handleSubmitAccount(onSaveAccount)} className="space-y-6 animate-fadeIn">
                        <div className="grid grid-cols-1 gap-6">
                            <div className="space-y-2">
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Rôle de l'utilisateur
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    {['AGENT', 'MANAGER', 'VALIDATOR'].map((role) => {
                                        // Seuls les SUPER_ADMIN peuvent attribuer le rôle SUPER_ADMIN
                                        const disabled = role === 'SUPER_ADMIN' && !isSuperAdmin(currentUser);

                                        return (
                                            <label
                                                key={role}
                                                className={cn(
                                                    "relative flex flex-col p-3 border rounded-xl cursor-pointer transition-all",
                                                    watchAccount('role') === role
                                                        ? "border-blue-500 bg-blue-50 dark:bg-blue-900/30 ring-1 ring-blue-500"
                                                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700",
                                                    disabled && "opacity-50 cursor-not-allowed grayscale"
                                                )}
                                            >
                                                <input
                                                    type="radio"
                                                    value={role}
                                                    disabled={disabled}
                                                    className="sr-only"
                                                    {...registerAccount('role')}
                                                />
                                                <span className="text-[10px] font-black text-slate-900 dark:text-white uppercase tracking-widest">{role.replace('_', ' ')}</span>
                                                <span className="text-[9px] text-slate-500 mt-1 font-medium leading-tight">
                                                    {role === 'AGENT' && "Opérationnel standard"}
                                                    {role === 'MANAGER' && "Gestion d'équipe"}
                                                    {role === 'VALIDATOR' && "Validation contrôle qualité"}
                                                    {role === 'ADMIN' && "Configuration système"}
                                                    {role === 'SUPER_ADMIN' && "Contrôle global"}
                                                    {role === 'PARTNER' && "Accès portail extérieur"}
                                                </span>
                                                {watchAccount('role') === role && (
                                                    <div className="absolute top-2 right-2 text-blue-600 dark:text-blue-400">
                                                        <CheckCircle2 size={12} />
                                                    </div>
                                                )}
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <Input
                                label="ID du Manager (Optionnel)"
                                placeholder="UUID du responsable"
                                {...registerAccount('managerId')}
                                error={errorsAccount.managerId?.message as string}
                            />

                            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                                <h5 className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest flex items-center gap-2">
                                    <Briefcase size={12} />
                                    Métadonnées du compte
                                </h5>
                                <div className="grid grid-cols-2 gap-y-2 text-[10px]">
                                    <div className="text-slate-500">Créé le :</div>
                                    <div className="text-slate-900 dark:text-slate-200 font-bold">
                                        {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
                                    </div>
                                    <div className="text-slate-500">Dernière MAJ :</div>
                                    <div className="text-slate-900 dark:text-slate-200 font-bold">
                                        {user?.updatedAt ? new Date(user.updatedAt).toLocaleDateString() : 'N/A'}
                                    </div>
                                    <div className="text-slate-500">Workspace :</div>
                                    <div className="text-violet-600 dark:text-violet-400 font-black">
                                        {user?.workspace?.name || 'Par défaut'}
                                    </div>
                                    <div className="text-slate-500">ID Système :</div>
                                    <div className="text-slate-900 dark:text-slate-200 font-mono truncate" title={user?.id}>
                                        {user?.id?.substring(0, 13)}...
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="pt-4 mt-6 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                            <Button
                                type="submit"
                                isLoading={isLoading}
                                className="font-bold uppercase tracking-wider text-[10px] px-6 min-w-[180px]"
                            >
                                {!isLoading && <Settings size={14} className="mr-2" />}
                                {isLoading ? "Mise à jour..." : "Mettre à jour le compte"}
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

export const UserAccountDrawer: React.FC<UserAccountDrawerProps> = ({
    isOpen,
    onClose,
    user,
    currentUser,
    onUpdate
}) => {
    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={user ? `Gestion : ${user.name || user.email}` : "Chargement..."}
            width="max-w-xl"
        >
            {isOpen && (
                <UserAccountDrawerContent
                    user={user}
                    currentUser={currentUser}
                    onUpdate={onUpdate}
                    onClose={onClose}
                />
            )}
        </Drawer>
    );
};
