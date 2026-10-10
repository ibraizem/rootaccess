import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Drawer } from '../components/ui/Drawer';
import {
    Bell,
    Lock,
    Globe,
    Database,
    Sliders,
    Smartphone,
    Mail,
    MessageSquare,
    Shield,
    Key,
    LogOut,
    Check,
    RefreshCw,
    Zap,
    Loader2,
    Trash2,
    Settings as SettingsIcon,
    CreditCard,
    Users,
    Activity,
    FileText,
    TrendingUp,
    AlertTriangle,
    Clock,
    Building2,
    Video,
    Phone,
    FileCheck,
    Calendar,
    HardDrive
} from 'lucide-react';
import api, { Workspace, NotificationSettings, ImportSettings, ApiKey } from '../services/api';
import { authService } from '../services/auth';
import { useToast } from '../components/ui/Toast';
import { QRCodeCanvas } from 'qrcode.react';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';
import { useAuth } from '../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import { Sun } from 'lucide-react';
import SolarSettings from './settings/SolarSettings';
import { allaxBillingApi, type AllaxCurrentPlan, type AllaxUsageSnapshot } from '../services/allax-billing-api';

export const Settings: React.FC = () => {
    const [activeTab, setActiveTab] = useState('general');
    const { success, error } = useToast();
    const { user: currentUser } = useAuth();
    const { t } = useTranslation();
    const userRole = currentUser?.role?.toUpperCase();
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN';

    // Data states
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [notifSettings, setNotifSettings] = useState<NotificationSettings | null>(null);
    const [importSettings, setImportSettings] = useState<ImportSettings | null>(null);
    const [sessions, setSessions] = useState<any[]>([]);
    const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // SaaS Usage states
    const [saasDashboard, setSaasDashboard] = useState<any>(null);
    const [saasLoading, setSaasLoading] = useState(false);
    const [cardInfo, setCardInfo] = useState<any>(null);
    const [allaxPlan, setAllaxPlan] = useState<AllaxCurrentPlan | null>(null);
    const [allaxUsage, setAllaxUsage] = useState<AllaxUsageSnapshot | null>(null);
    const [searchParams, setSearchParams] = useSearchParams();

    // Loading states
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    // 2FA States
    const [is2FAModalOpen, setIs2FAModalOpen] = useState(false);
    const [totpUri, setTotpUri] = useState('');
    const [twoFactorCode, setTwoFactorCode] = useState('');
    const [confirmationPassword, setConfirmationPassword] = useState('');
    const [is2FAEnabled, setIs2FAEnabled] = useState(false);
    const [isVerifying2FA, setIsVerifying2FA] = useState(false);
    const [setupStep, setSetupStep] = useState<'password' | 'qrcode' | 'disable-password'>('password');

    // Integration States
    const [integrations, setIntegrations] = useState<any[]>([]);
    const [isIntegrationDrawerOpen, setIsIntegrationDrawerOpen] = useState(false);
    const [selectedIntegration, setSelectedIntegration] = useState<any>(null);
    const [integrationForm, setIntegrationForm] = useState<any>({
        apiKey: '',
        apiSecret: '',
        clientId: '',
        tenantId: '',
        sandbox: false,
        webhookUrl: '',
    });

    useEffect(() => {
        fetchAllSettings();
        fetchSessions();
        fetchApiKeys();
        handleStripeCallback();
        handleOAuthCallback();
    }, []);

    useEffect(() => {
        if (currentUser?.workspaceId) {
            fetchSaasUsage();
            fetchIntegrations();
        }
    }, [currentUser?.workspaceId]);

    const handleStripeCallback = () => {
        const stripeStatus = searchParams.get('stripe');
        const tab = searchParams.get('tab');

        if (tab === 'usage') {
            setActiveTab('usage');
        }

        if (stripeStatus === 'success') {
            success('Votre carte a été enregistrée avec succès !');
            // Nettoyer l'URL
            searchParams.delete('stripe');
            setSearchParams(searchParams);
        } else if (stripeStatus === 'cancel') {
            error('L\'enregistrement de la carte a été annulé.');
            // Nettoyer l'URL
            searchParams.delete('stripe');
            setSearchParams(searchParams);
        }
    };

    const handleOAuthCallback = async () => {
        const code = searchParams.get('code');
        const state = searchParams.get('state') || '';
        if (!code) return;

        try {
            if (state.startsWith('gmail:')) {
                await api.connectGmail(code);
                success('Compte Gmail connecté avec succès !');
            } else if (state.startsWith('drive:')) {
                await api.connectDrive(code);
                success('Google Drive connecté avec succès !');
            }
            fetchIntegrations();
        } catch (err: any) {
            error(`Échec de la connexion : ${err.message || 'Erreur inconnue'}`);
        }
        searchParams.delete('code');
        searchParams.delete('state');
        setSearchParams(searchParams);
    };

    const fetchSessions = async () => {
        try {
            const { data } = await authService.listSessions();
            if (data) setSessions(data);
        } catch (err) {
            console.error("Failed to fetch sessions", err);
        }
    };

    const fetchApiKeys = async () => {
        try {
            const keys = await api.getApiKeys();
            setApiKeys(keys);
        } catch (err) {
            console.error("Failed to fetch API keys", err);
        }
    };

    const fetchIntegrations = async () => {
        if (!currentUser?.workspaceId) return;
        const baseIntegrations = [
            { id: 'outlook', name: "Outlook", icon: Mail, status: "disconnected", desc: "Synchronisation des emails et du calendrier Microsoft." },
            { id: 'teams', name: "Teams", icon: Video, status: "disconnected", desc: "Visioconférences et notifications collaboratives." },
            { id: 'docusign', name: "DocuSign", icon: FileCheck, status: "disconnected", desc: "Signature électronique de documents contractuels." },
            { id: 'yousign', name: "Yousign", icon: FileCheck, status: "disconnected", desc: "Alternative européenne pour la signature électronique." },
            { id: 'onoff', name: "OnOff Business", icon: MessageSquare, status: "disconnected", desc: "Gestion des lignes mobiles professionnelles et SMS." },
            { id: 'aircall', name: "Aircall", icon: Phone, status: "disconnected", desc: "Système de téléphonie cloud pour vos équipes." },
            { id: 'gmail', name: "Gmail", icon: Mail, status: "disconnected", desc: "Envoyez et gérez vos emails depuis le CRM." },
            { id: 'whatsapp', name: "WhatsApp Business", icon: MessageSquare, status: "disconnected", desc: "Campagnes SMS/WhatsApp automatisées." },
            { id: 'calendly', name: "Calendly", icon: Calendar, status: "disconnected", desc: "Synchronisez les rendez-vous Calendly dans le CRM." },
            { id: 'drive', name: "Google Drive", icon: HardDrive, status: "disconnected", desc: "Accédez à vos fichiers Drive depuis le CRM." },
        ];

        try {
            const [sigConfigs, teamsConfig, telephonyConfigs, mailProviders, whatsAppConfig, calendlyConfig, driveProviders] = await Promise.all([
                api.getSignatureProviderConfigs(currentUser.workspaceId),
                api.getTeamsWebhook(currentUser.workspaceId).catch(() => null),
                api.getTelephonyConfigs(currentUser.workspaceId).catch(() => []),
                api.getMailProviders().catch(() => []),
                api.getWhatsAppConfig(currentUser.workspaceId).catch(() => null),
                api.getCalendlyConfig(currentUser.workspaceId).catch(() => null),
                api.getDriveProviders().catch(() => []),
            ]);

            const updatedIntegrations = baseIntegrations.map(integration => {
                if (integration.name === 'DocuSign') {
                    const isConfigured = sigConfigs?.some((c: any) => c.provider === 'docusign' && c.isActive);
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'Yousign') {
                    const isConfigured = sigConfigs?.some((c: any) => c.provider === 'yousign' && c.isActive);
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'Teams') {
                    return { ...integration, status: teamsConfig?.webhookUrl ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'OnOff Business') {
                    const isConfigured = telephonyConfigs?.some((c: any) => c.provider === 'onoff' && c.isActive);
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'Aircall') {
                    const isConfigured = telephonyConfigs?.some((c: any) => c.provider === 'aircall' && c.isActive);
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'Gmail') {
                    const isConfigured = mailProviders?.some((c: any) => c.provider === 'gmail');
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'WhatsApp Business') {
                    const isConfigured = whatsAppConfig?.accessToken ? true : false;
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'Calendly') {
                    const isConfigured = calendlyConfig?.isActive && calendlyConfig?.webhookSecret ? true : false;
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                if (integration.name === 'Google Drive') {
                    const isConfigured = driveProviders?.some((c: any) => c.provider === 'google_drive');
                    return { ...integration, status: isConfigured ? 'connected' : 'disconnected' };
                }
                return integration;
            });
            setIntegrations(updatedIntegrations);
        } catch (err) {
            console.error("Failed to fetch integrations", err);
            setIntegrations(baseIntegrations);
        }
    };

    // BullChat states
    const [bullchatStatus, setBullchatStatus] = useState<any>({ connected: false });
    const bullchatPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    useEffect(() => {
        if (isIntegrationDrawerOpen && selectedIntegration?.name === 'WhatsApp Business') {
            const fetchStatus = async () => {
                try {
                    const status = await api.getBullChatStatus();
                    setBullchatStatus(status);
                } catch { /* endpoint may not be available */ }
            };
            fetchStatus();
            bullchatPollRef.current = setInterval(fetchStatus, 2000);
        } else {
            if (bullchatPollRef.current) {
                clearInterval(bullchatPollRef.current);
                bullchatPollRef.current = null;
            }
            setBullchatStatus({ connected: false });
        }
        return () => {
            if (bullchatPollRef.current) {
                clearInterval(bullchatPollRef.current);
            }
        };
    }, [isIntegrationDrawerOpen, selectedIntegration?.name]);

    useEffect(() => {
        if (isIntegrationDrawerOpen && selectedIntegration && currentUser?.workspaceId) {
            const loadConfig = async () => {
                try {
                    if (selectedIntegration.name === 'Teams') {
                        const config = await api.getTeamsWebhook(currentUser.workspaceId);
                        setIntegrationForm(prev => ({ ...prev, webhookUrl: config?.webhookUrl || "" }));
                    } else if (selectedIntegration.name === 'Outlook') {
                        const config = await api.getOutlookConfig(currentUser.workspaceId);
                        setIntegrationForm({
                            clientId: config?.clientId || "",
                            apiSecret: config?.clientSecret || "",
                            tenantId: config?.tenantId || "",
                            apiKey: "",
                            webhookUrl: "",
                            sandbox: false
                        });
                    } else if (['OnOff Business', 'Aircall'].includes(selectedIntegration.name)) {
                        const configs = await api.getTelephonyConfigs(currentUser.workspaceId);
                        const provider = selectedIntegration.name === 'Aircall' ? 'aircall' : 'onoff';
                        const config = configs.find(c => c.provider === provider);
                        setIntegrationForm({
                            apiKey: config?.apiKey || "",
                            apiSecret: config?.apiSecret || "",
                            webhookUrl: "",
                            clientId: "",
                            tenantId: "",
                            sandbox: false
                        });
                    } else if (['DocuSign', 'Yousign'].includes(selectedIntegration.name)) {
                        const configs = await api.getSignatureProviderConfigs(currentUser.workspaceId);
                        const provider = selectedIntegration.name.toLowerCase();
                        const config = configs.find(c => c.provider === provider);
                        setIntegrationForm({
                            apiKey: config?.apiKey || "",
                            apiSecret: config?.apiSecret || "",
                            webhookUrl: "",
                            clientId: "",
                            tenantId: "",
                            sandbox: config?.sandbox || false
                        });
                    } else if (selectedIntegration.name === 'Calendly') {
                        const config = await api.getCalendlyConfig(currentUser.workspaceId);
                        setIntegrationForm({
                            webhookSecret: config?.webhookSecret || "",
                            webhookUrl: config?.webhookUrl || "",
                            apiKey: "",
                            apiSecret: "",
                            clientId: "",
                            tenantId: "",
                            sandbox: false,
                        });
                    } else if (selectedIntegration.name === 'WhatsApp Business') {
                        const config = await api.getWhatsAppConfig(currentUser.workspaceId);
                        setIntegrationForm({
                            accessToken: config?.accessToken || "",
                            phoneNumberId: config?.phoneNumberId || "",
                            phoneNumber: config?.phoneNumber || "",
                            apiKey: "",
                            apiSecret: "",
                            webhookUrl: "",
                            clientId: "",
                            tenantId: "",
                            sandbox: false,
                        });
                    }
                } catch (err) {
                    console.error("Failed to load integration config", err);
                }
            };
            loadConfig();
        } else {
            setIntegrationForm({ apiKey: "", apiSecret: "", webhookUrl: "" });
        }
    }, [isIntegrationDrawerOpen, selectedIntegration, currentUser?.workspaceId]);

    const fetchSaasUsage = async () => {
        if (!currentUser?.workspaceId) return;
        setSaasLoading(true);
        try {
            const data = await api.getSaasDashboard(currentUser.workspaceId);
            setSaasDashboard(data);

            // Si c'est en mode carte, on récupère les infos de la carte
            if (data.subscription?.paymentMethod === 'CARD' || !data.subscription?.paymentMethod) {
                const card = await api.getStripeCardInfo(currentUser.workspaceId);
                setCardInfo(card);
            }

            // Allax billing (CRM Base + add-ons + crédits)
            try {
                const [plan, usage] = await Promise.all([
                    allaxBillingApi.getCurrentPlan(),
                    allaxBillingApi.getUsage(),
                ]);
                setAllaxPlan(plan);
                setAllaxUsage(usage);
            } catch { /* allax billing pas encore configuré */ }
        } catch (err: any) {
            console.error('Failed to fetch SaaS usage', err);
        } finally {
            setSaasLoading(false);
        }
    };

    const handleAddStripeCard = async () => {
        try {
            // Récupérer l'user courant pour l'email
            const session = await authService.getSession();
            if (!session?.user?.email) {
                error('Utilisateur non identifié');
                return;
            }

            const { url } = await api.createStripeCheckoutSession({
                email: session.user.email,
                name: session.user.name || undefined
            }, currentUser?.workspaceId || '');

            // Redirection vers Stripe
            window.location.href = url;
        } catch (err: any) {
            console.error('Failed to create stripe session', err);
            error(err.response?.data?.message === 'STRIPE_NOT_CONFIGURED'
                ? 'Stripe n\'est pas configuré sur le serveur'
                : 'Erreur lors de l\'ouverture du module de paiement');
        }
    };

    const handleOpenStripePortal = async () => {
        if (!currentUser?.workspaceId) return;
        try {
            const { url } = await api.createStripePortalSession(currentUser.workspaceId);
            window.location.href = url;
        } catch (err) {
            console.error('Failed to open stripe portal', err);
            error('Erreur lors de l\'ouverture du portail de paiement');
        }
    };

    // --- REPLACER LE BLOC DE RENDU DE CARTE DANS renderUsage ---
    // (Je vais faire un Multi-Replace pour plus de propreté)


    const fetchAllSettings = async () => {
        setIsLoading(true);
        try {
            const [ws, ns, is, session] = await Promise.all([
                api.getWorkspace(),
                api.getNotificationSettings(),
                api.getImportSettings(),
                authService.getSession()
            ]);
            setWorkspace(ws);
            setNotifSettings(ns);
            setImportSettings(is);
            if (session?.user?.twoFactorEnabled) {
                setIs2FAEnabled(true);
            }
        } catch (err) {
            console.error("Failed to fetch settings", err);
            error("Erreur lors du chargement des paramètres");
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveWorkspace = async () => {
        if (!workspace) return;
        setIsSaving(true);
        try {
            await api.updateWorkspace(workspace);
            success("Paramètres de l'organisation enregistrés !");
        } catch (err) {
            error("Erreur lors de l'enregistrement");
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveNotifications = async () => {
        if (!notifSettings) return;
        setIsSaving(true);
        try {
            await api.updateNotificationSettings(notifSettings);
            success("Préférences de notification mises à jour !");
        } catch (err) {
            error("Erreur lors de la mise à jour");
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveImport = async () => {
        if (!importSettings) return;
        setIsSaving(true);
        try {
            await api.updateImportSettings(importSettings);
            success("Règles d'importation sauvegardées !");
        } catch (err) {
            error("Erreur lors de la sauvegarde");
        } finally {
            setIsSaving(false);
        }
    };

    const handleRevokeSession = async (id: string) => {
        try {
            await authService.revokeSession(id);
            success("Session révoquée");
            fetchSessions();
        } catch (err) {
            error("Erreur lors de la révocation");
        }
    };

    const handleRevokeOtherSessions = async () => {
        try {
            await authService.revokeOtherSessions();
            success("Toutes les autres sessions ont été déconnectées");
            fetchSessions();
        } catch (err) {
            error("Erreur lors de la déconnexion des sessions");
        }
    };

    const handleGenerateKey = async () => {
        setIsSaving(true);
        try {
            await api.generateApiKey();
            success("Nouvelle clé API générée");
            fetchApiKeys();
        } catch (err) {
            error("Erreur lors de la génération");
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteKey = async (id: string) => {
        try {
            await api.deleteApiKey(id);
            success("Clé API supprimée");
            fetchApiKeys();
        } catch (err) {
            error("Erreur lors de la suppression");
        }
    };

    const handleSetup2FA = async () => {
        setSetupStep('password');
        setConfirmationPassword('');
        setTwoFactorCode('');
        setIs2FAModalOpen(true);
    };

    const handleConfirmPasswordFor2FA = async () => {
        if (!confirmationPassword) return;
        setIsVerifying2FA(true);
        try {
            const data = await authService.getTotpUri(confirmationPassword);
            if (data?.totpURI) {
                setTotpUri(data.totpURI);
                setSetupStep('qrcode');
            }
        } catch (err: any) {
            error(err.message || "Mot de passe incorrect");
        } finally {
            setIsVerifying2FA(false);
        }
    };

    const handleVerifyAndEnable2FA = async () => {
        if (!twoFactorCode) return;
        setIsVerifying2FA(true);
        try {
            // 1. Verify TOTP first
            await authService.verifyTotp(twoFactorCode);
            // 2. Then enable it (Requires password again in better-auth)
            await authService.enableTwoFactor(confirmationPassword);

            success("Authentification à deux facteurs activée !");
            setIs2FAEnabled(true);
            setIs2FAModalOpen(false);
            setTwoFactorCode('');
            setConfirmationPassword('');
        } catch (err: any) {
            error(err.message || "Code invalide");
        } finally {
            setIsVerifying2FA(false);
        }
    };

    const handleDisable2FA = async () => {
        setSetupStep('disable-password');
        setConfirmationPassword('');
        setIs2FAModalOpen(true);
    };

    const handleConfirmDisable2FA = async () => {
        if (!confirmationPassword) return;
        setIsVerifying2FA(true);
        try {
            await authService.disableTwoFactor(confirmationPassword);
            success("Authentification à deux facteurs désactivée");
            setIs2FAEnabled(false);
            setIs2FAModalOpen(false);
            setConfirmationPassword('');
        } catch (err: any) {
            error(err.message || "Mot de passe incorrect");
        } finally {
            setIsVerifying2FA(false);
        }
    };

    const handleLogoClick = () => {
        fileInputRef.current?.click();
    };

    const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !workspace) return;

        // Check file size (max 2MB)
        if (file.size > 2 * 1024 * 1024) {
            error("Le logo est trop lourd (max 2Mo)");
            return;
        }

        const reader = new FileReader();
        reader.onloadend = async () => {
            const base64 = reader.result as string;
            setWorkspace({ ...workspace, logo: base64 });

            // Auto-save logo
            try {
                await api.updateWorkspace({ ...workspace, logo: base64 });
                success("Logo mis à jour !");
            } catch (err) {
                error("Erreur lors de l'enregistrement du logo");
            }
        };
        reader.readAsDataURL(file);
    };

    // --- CONTENU DES MODULES ---

    const renderGeneral = () => {
        if (!workspace) return <div className="flex justify-center p-12"><Loader2 className="animate-spin text-primary-500" /></div>;

        return (
            <div className="space-y-6 animate-fadeIn">
                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">Profil de l'Espace de Travail</h3>
                    <div className="space-y-5">
                        <div className="flex items-center gap-4">
                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleLogoChange}
                                accept="image/*"
                                className="hidden"
                            />
                            {workspace.logo ? (
                                <img
                                    src={workspace.logo}
                                    alt="Logo"
                                    className="w-14 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm"
                                />
                            ) : (
                                <div className="w-14 h-14 bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-500 border border-primary-200 dark:border-primary-900/50 rounded-lg flex items-center justify-center text-lg font-bold shadow-sm transition-colors">
                                    {workspace.name.substring(0, 2).toUpperCase()}
                                </div>
                            )}
                            <div>
                                <Button
                                    variant="outline"
                                    className="mb-0.5 h-6 px-1.5 text-[10px]"
                                    onClick={handleLogoClick}
                                >
                                    Changer le logo
                                </Button>
                                <p className="text-[10px] text-slate-500">JPG, PNG ou GIF. Max 2MB.</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">Nom de l'organisation</label>
                                <input
                                    type="text"
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-[11px] focus:ring-1 focus:ring-primary-500 outline-none transition-colors"
                                    value={workspace.name}
                                    onChange={(e) => setWorkspace({ ...workspace, name: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-0.5">ID Espace de travail</label>
                                <input type="text" disabled className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 rounded-lg px-2.5 py-1.5 text-[11px] cursor-not-allowed transition-colors" value={workspace.id} />
                            </div>
                        </div>
                    </div>
                </Card>

                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">Localisation & Langue</h3>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">Langue de l'interface</p>
                                <p className="text-[11px] text-slate-500 leading-none">Ceci modifiera la langue pour tous les membres.</p>
                            </div>
                            <select
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-2 py-1.5 text-[11px] w-40 focus:ring-1 focus:ring-primary-500 outline-none transition-colors"
                                value={workspace.language}
                                onChange={(e) => setWorkspace({ ...workspace, language: e.target.value })}
                            >
                                <option value="fr">Français (France)</option>
                                <option value="en">English (US)</option>
                                <option value="de">Deutsch</option>
                                <option value="es">Español</option>
                            </select>
                        </div>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">Fuseau horaire</p>
                                <p className="text-[11px] text-slate-500 leading-none">Utilisé pour la planification.</p>
                            </div>
                            <select
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-2 py-1.5 text-[11px] w-40 focus:ring-1 focus:ring-primary-500 outline-none transition-colors"
                                value={workspace.timezone}
                                onChange={(e) => setWorkspace({ ...workspace, timezone: e.target.value })}
                            >
                                <option value="Europe/Paris">Europe/Paris (GMT+1)</option>
                                <option value="Europe/London">Europe/London (GMT+0)</option>
                                <option value="America/New_York">America/New_York (GMT-5)</option>
                            </select>
                        </div>
                    </div>
                </Card>

                <div className="flex justify-end">
                    <Button onClick={handleSaveWorkspace} disabled={isSaving}>
                        {isSaving && <Loader2 className="mr-2 animate-spin" size={16} />}
                        Enregistrer les modifications
                    </Button>
                </div>
            </div>
        );
    };

    const renderNotifications = () => {
        if (!notifSettings) return <div className="flex justify-center p-12"><Loader2 className="animate-spin text-primary-500" /></div>;

        const toggleSetting = (key: string) => {
            const k = key as keyof NotificationSettings;
            setNotifSettings({ ...notifSettings, [k]: !notifSettings[k] });
        };

        const notificationItems = [
            { title: "Nouveaux Leads", desc: "Recevoir une alerte quand un nouveau lead est importé ou créé.", emailKey: 'newLeadsEmail', pushKey: 'newLeadsPush' },
            { title: "Fin de Campagne", desc: "Alerte 24h avant la fin d'une campagne marketing.", emailKey: 'campEndEmail', pushKey: 'campEndPush' },
            { title: "Rapports Hebdomadaires", desc: "Résumé des performances envoyé chaque lundi matin.", emailKey: 'weeklyRepEmail', pushKey: 'weeklyRepPush' },
            { title: "Activité de l'équipe", desc: "Notification lors d'une invitation ou modification de rôle.", emailKey: 'teamActEmail', pushKey: 'teamActPush' },
        ];

        return (
            <div className="space-y-6 animate-fadeIn">
                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">Préférences de Notification</h3>
                    <div className="space-y-3">
                        {notificationItems.map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0 transition-colors">
                                <div>
                                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-tight">{item.title}</p>
                                    <p className="text-[11px] text-slate-500 leading-tight">{item.desc}</p>
                                </div>
                                <div className="flex gap-3">
                                    {'emailKey' in item && (
                                        <div className="flex items-center gap-1.5 group">
                                            <div
                                                onClick={() => toggleSetting(item.emailKey)}
                                                className={`w-8 h-4 rounded-full transition-colors relative cursor-pointer ${notifSettings[item.emailKey as keyof NotificationSettings] ? 'bg-primary-600' : 'bg-slate-200 dark:bg-slate-700'}`}
                                            >
                                                <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${notifSettings[item.emailKey as keyof NotificationSettings] ? 'left-4.5' : 'left-0.5'}`} />
                                            </div>
                                            <span className="text-[10px] text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">Email</span>
                                        </div>
                                    )}
                                    {'pushKey' in item && (
                                        <div className="flex items-center gap-1.5 group">
                                            <div
                                                onClick={() => toggleSetting(item.pushKey)}
                                                className={`w-8 h-4 rounded-full transition-colors relative cursor-pointer ${notifSettings[item.pushKey as keyof NotificationSettings] ? 'bg-primary-600' : 'bg-slate-200 dark:bg-slate-700'}`}
                                            >
                                                <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${notifSettings[item.pushKey as keyof NotificationSettings] ? 'left-4.5' : 'left-0.5'}`} />
                                            </div>
                                            <span className="text-[10px] text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">Push</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
                <div className="flex justify-end">
                    <Button onClick={handleSaveNotifications} disabled={isSaving}>
                        {isSaving && <Loader2 className="mr-2 animate-spin" size={16} />}
                        Mettre à jour les préférences
                    </Button>
                </div>
            </div>
        );
    };

    const renderSecurity = () => (
        <div className="space-y-6 animate-fadeIn">
            <Card>
                <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg transition-colors ${is2FAEnabled ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400'}`}>
                        <Shield size={20} />
                    </div>
                    <div className="flex-1">
                        <div className="flex items-center gap-2">
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white transition-colors uppercase tracking-wider">Authentification à Deux Facteurs (2FA)</h3>
                            {is2FAEnabled && (
                                <span className="px-1.5 py-0.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-[9px] font-bold uppercase rounded-full">Actif</span>
                            )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                            {is2FAEnabled
                                ? "Votre compte est protégé par 2FA."
                                : "Ajoutez un code de vérification lors de la connexion."}
                        </p>
                        <div className="mt-2.5">
                            {is2FAEnabled ? (
                                <Button className="h-6 px-1.5 text-[10px] text-red-600 dark:text-red-500 border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-900/20 w-fit" variant="outline" onClick={handleDisable2FA}>
                                    Désactiver 2FA
                                </Button>
                            ) : (
                                <Button className="h-6 px-1.5 text-[10px] w-fit" variant="outline" onClick={handleSetup2FA}>Configurer 2FA</Button>
                            )}
                        </div>
                    </div>
                </div>
            </Card>

            <Card>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">Sessions Actives</h3>
                <div className="space-y-2">
                    {sessions.map((session, idx) => (
                        <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 transition-colors">
                            <div className="flex items-center gap-2.5">
                                <div className="bg-white dark:bg-slate-900 p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 transition-colors">
                                    {session.userAgent?.toLowerCase().includes("iphone") ? <Smartphone size={14} /> : <Globe size={14} />}
                                </div>
                                <div>
                                    <p className="font-bold text-slate-900 dark:text-slate-200 text-[11px] flex items-center gap-1.5 transition-colors leading-tight">
                                        {session.userAgent || "Appareil inconnu"}
                                        {/* session.current logic could be added here if session objects include it */}
                                    </p>
                                    <p className="text-[10px] text-slate-500 leading-tight">{session.ipAddress || 'IP Inconnue'} • {new Date(session.createdAt).toLocaleString()}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => handleRevokeSession(session.id)}
                                className="text-[10px] text-red-600 dark:text-red-500 hover:text-red-700 dark:hover:text-red-400 hover:underline font-bold transition-colors uppercase"
                            >
                                Révoquer
                            </button>
                        </div>
                    ))}
                    {sessions.length === 0 && (
                        <p className="text-[11px] text-slate-500 py-2 text-center">Aucune session active trouvée.</p>
                    )}
                </div>
                <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <Button
                        variant="ghost"
                        onClick={handleRevokeOtherSessions}
                        className="h-6 px-1.5 text-[10px] text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-700 dark:hover:text-red-400 w-full justify-center"
                    >
                        <LogOut size={12} className="mr-1.5" /> Déconnecter les autres sessions
                    </Button>
                </div>
            </Card>

            <Card>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">Politique de mot de passe</h3>
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">Expiration des mots de passe</p>
                            <p className="text-[11px] text-slate-500 leading-none">Forcer les utilisateurs à changer expirer.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer scale-90">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={workspace.passwordExpirationEnabled}
                                onChange={(e) => setWorkspace({ ...workspace, passwordExpirationEnabled: e.target.checked })}
                            />
                            <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600 transition-colors"></div>
                        </label>
                    </div>

                    {workspace.passwordExpirationEnabled && (
                        <div className="flex items-center justify-between animate-fadeIn">
                            <div>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">Délai (jours)</p>
                                <p className="text-[11px] text-slate-500 leading-none">Jours avant expiration.</p>
                            </div>
                            <input
                                type="number"
                                className="w-16 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-2 py-1 text-[11px] focus:ring-1 focus:ring-primary-500 outline-none transition-colors text-center"
                                value={workspace.passwordExpirationDays}
                                onChange={(e) => setWorkspace({ ...workspace, passwordExpirationDays: parseInt(e.target.value) || 90 })}
                                min="1"
                                max="365"
                            />
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );

    const renderIntegrations = () => (
        <div className="space-y-4 animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {integrations.map((app, idx) => (
                    <Card key={idx} className="flex flex-col justify-between">
                        <div className="flex justify-between items-start mb-2">
                            <div className={`p-2 rounded-lg transition-colors ${app.status === 'connected' ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                                <app.icon size={16} />
                            </div>
                            {app.status === 'connected' ? (
                                <span className="flex items-center gap-1 text-[9px] font-bold text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-1.5 py-0.5 rounded-full border border-green-200 dark:border-green-900/30 transition-colors uppercase">
                                    <Check size={10} /> Connecté
                                </span>
                            ) : (
                                <span className="text-[9px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 transition-colors uppercase">
                                    Déconnecté
                                </span>
                            )}
                        </div>
                        <div>
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white transition-colors">{app.name}</h4>
                            <p className="text-[11px] text-slate-500 leading-tight min-h-[28px] mt-0.5">{app.desc}</p>
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 transition-colors">
                            <Button
                                variant={app.status === 'connected' ? 'outline' : 'primary'}
                                className="h-6 px-1.5 text-[10px] w-full"
                                onClick={() => {
                                    setSelectedIntegration(app);
                                    setIntegrationForm({
                                        apiKey: '',
                                        apiSecret: '',
                                        sandbox: false,
                                        webhookUrl: '',
                                    });
                                    setIsIntegrationDrawerOpen(true);
                                }}
                            >
                                {app.status === 'connected' ? 'Configurer' : 'Connecter'}
                            </Button>
                        </div>
                    </Card>
                ))}
            </div>

            <Card>
                <div className="flex items-center justify-between mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white transition-colors uppercase tracking-wider">Clés API</h3>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">Gérez les clés d'accès.</p>
                    </div>
                    <Button className="h-6 px-1.5 text-[10px]" onClick={handleGenerateKey} disabled={isSaving}>
                        {isSaving ? <Loader2 className="mr-1.5 animate-spin" size={14} /> : <Key size={14} className="mr-1.5" />}
                        Générer
                    </Button>
                </div>

                <div className="space-y-2">
                    {apiKeys.map((key, idx) => (
                        <div key={idx} className="bg-slate-50 dark:bg-slate-950 rounded-lg p-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 flex justify-between items-center border border-slate-200 dark:border-slate-800 transition-colors">
                            <div className="flex flex-col">
                                <span className="text-xs font-bold text-slate-900 dark:text-white font-sans">{key.name}</span>
                                <span className="text-[10px] opacity-70 mt-0.5">{key.key.substring(0, 12)}...</span>
                            </div>
                            <div className="flex gap-2">
                                <span className="text-[9px] text-green-600 bg-green-50 dark:bg-green-900/20 px-1.5 py-0.5 rounded-full border border-green-200 dark:border-green-900/50 uppercase font-bold self-center">Active</span>
                                <button
                                    onClick={() => handleDeleteKey(key.id)}
                                    className="text-red-500 hover:text-red-700 transition-colors p-1 bg-red-50 dark:bg-red-900/10 rounded"
                                    title="Supprimer la clé"
                                >
                                    <Trash2 size={12} />
                                </button>
                            </div>
                        </div>
                    ))}
                    {apiKeys.length === 0 && (
                        <p className="text-[11px] text-slate-500 py-2 text-center">Aucune clé API active.</p>
                    )}
                </div>
            </Card>
        </div>
    );

    const renderImport = () => {
        if (!importSettings) return <div className="flex justify-center p-12"><Loader2 className="animate-spin text-primary-500" /></div>;

        return (
            <div className="space-y-4 animate-fadeIn">
                <Card>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">Paramètres d'Importation</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-tight">Définissez le comportement par défaut lors de l'importation de fichiers CSV/Excel.</p>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">Détection d'en-têtes</p>
                                <p className="text-xs text-slate-500 leading-tight mt-0.5">Première ligne comme titres.</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer scale-90">
                                <input
                                    type="checkbox"
                                    checked={importSettings.detectHeaders}
                                    onChange={() => setImportSettings({ ...importSettings, detectHeaders: !importSettings.detectHeaders })}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600 transition-all"></div>
                            </label>
                        </div>

                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">Doublons Email</p>
                                <p className="text-xs text-slate-500 leading-tight mt-0.5">Si un email existe déjà.</p>
                            </div>
                            <select
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-2 py-1.5 text-xs font-medium w-48 focus:ring-1 focus:ring-primary-500 outline-none transition-colors"
                                value={importSettings.duplicateHandle}
                                onChange={(e) => setImportSettings({ ...importSettings, duplicateHandle: e.target.value })}
                            >
                                <option value="skip">Ignorer</option>
                                <option value="update">Mettre à jour</option>
                                <option value="duplicate">Créer un doublon</option>
                            </select>
                        </div>

                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">Encodage par défaut</p>
                                <p className="text-xs text-slate-500 leading-tight mt-0.5">Pour les fichiers CSV.</p>
                            </div>
                            <select
                                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg px-2 py-1.5 text-xs font-medium w-48 focus:ring-1 focus:ring-primary-500 outline-none transition-colors"
                                value={importSettings.defaultEncoding}
                                onChange={(e) => setImportSettings({ ...importSettings, defaultEncoding: e.target.value })}
                            >
                                <option value="UTF-8">UTF-8 (Rec.)</option>
                                <option value="Windows-1252">Win-1252</option>
                                <option value="ISO-8859-1">ISO-8859-1</option>
                            </select>
                        </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end transition-colors">
                        <Button size="sm" onClick={handleSaveImport} disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-1.5 animate-spin" size={14} />}
                            Sauvegarder
                        </Button>
                    </div>
                </Card>
            </div>
        );
    };

    // --- USAGES & ABONNEMENT TAB ---

    const SAAS_STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
        ACTIVE: { label: 'Actif', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-900/50' },
        TRIAL: { label: 'Essai', color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-900/50' },
        SUSPENDED: { label: 'Suspendu', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-900/50' },
        CANCELLED: { label: 'Annulé', color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-900/50' },
    };

    const INV_STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
        PENDING: { label: 'En attente', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/20' },
        PAID: { label: 'Payée', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/20' },
        OVERDUE: { label: 'En retard', color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-900/20' },
        CANCELLED: { label: 'Annulée', color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' },
        REFUNDED: { label: 'Remboursée', color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' },
    };

    const renderUsage = () => {
        if (saasLoading) {
            return <div className="flex justify-center p-12"><Loader2 className="animate-spin text-primary-500" /></div>;
        }

        if (!saasDashboard) {
            return (
                <div className="flex flex-col items-center justify-center p-12 space-y-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                    <CreditCard size={32} className="text-slate-300" />
                    <div className="text-center">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">Aucune donnée de facturation</p>
                        <p className="text-xs text-slate-500 mt-1">Impossible de charger les informations de votre abonnement.</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={fetchSaasUsage} className="text-[10px] font-black uppercase">
                        <RefreshCw size={12} className="mr-1" /> Réessayer
                    </Button>
                </div>
            );
        }

        const sub = saasDashboard.subscription;
        const usage = saasDashboard.usage;
        const billing = saasDashboard.billing;
        const users = saasDashboard.users;
        const subStatus = sub ? SAAS_STATUS_MAP[sub.status] || SAAS_STATUS_MAP.ACTIVE : null;

        return (
            <div className="space-y-4 animate-fadeIn">
                {/* KPI Row */}
                <div className="grid grid-cols-2 gap-3">
                    <Card>
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">Plan Allax</p>
                                <p className="text-lg font-black text-slate-900 dark:text-white leading-none">{allaxPlan?.info.label || 'CRM Base'}</p>
                                {allaxPlan && (
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                                        {allaxPlan.info.priceMonthlyEur} € HT/mois
                                        {allaxPlan.addons.length > 0 && ` + ${allaxPlan.addonInfos.length} add-on(s)`}
                                    </p>
                                )}
                            </div>
                            <div className="p-1.5 rounded-lg bg-primary-50 dark:bg-primary-900/20 text-primary-500"><Zap size={16} /></div>
                        </div>
                    </Card>
                    <Card>
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">Crédits Data</p>
                                <p className="text-lg font-black text-slate-900 dark:text-white leading-none">
                                    {allaxPlan?.credits ? allaxPlan.credits.remaining.toLocaleString('fr-FR') : '—'}
                                </p>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                                    {allaxPlan?.credits ? `${allaxPlan.credits.used} utilisés / ${allaxPlan.credits.total} total` : 'Aucun crédit'}
                                </p>
                            </div>
                            <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-500"><TrendingUp size={16} /></div>
                        </div>
                    </Card>
                </div>

                {/* Abonnement Allax */}
                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 uppercase tracking-wider">Abonnement Allax</h3>
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-500 font-medium">Plan</span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {allaxPlan ? `${allaxPlan.info.label} — ${allaxPlan.info.priceMonthlyEur} € HT/mois` : 'Aucun abonnement'}
                            </span>
                        </div>
                        {allaxPlan && allaxPlan.addons.length > 0 && (
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] text-slate-500 font-medium">Add-ons</span>
                                <div className="flex flex-wrap gap-1">
                                    {allaxPlan.addonInfos.map(a => (
                                        <span key={a.code} className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50">
                                            {a.label} +{a.priceMonthlyEur}€
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                        {allaxPlan?.stripeSubscriptionId && (
                            <>
                                {allaxPlan.currentPeriodEnd && (
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] text-slate-500 font-medium">Cycle jusqu'au</span>
                                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                                            {new Date(allaxPlan.currentPeriodEnd).toLocaleDateString('fr-FR')}
                                            {allaxPlan.cancelAtPeriodEnd && (
                                                <span className="ml-2 text-amber-600">• Annulation prévue</span>
                                            )}
                                        </span>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </Card>

                {/* Moyen de paiement */}
                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 uppercase tracking-wider">Moyen de paiement</h3>
                    <div className="space-y-3">
                        {/* Sélection du mode */}
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={async () => {
                                    if (!currentUser?.workspaceId) return;
                                    try {
                                        await api.updateSaasSubscription(currentUser.workspaceId, { paymentMethod: 'CARD' });
                                        success('Mode de paiement mis à jour : Carte');
                                        fetchSaasUsage();
                                    } catch { error('Erreur lors de la mise à jour'); }
                                }}
                                className={cn(
                                    'flex items-center gap-2 p-2.5 rounded-lg border-2 transition-all text-left',
                                    (sub?.paymentMethod === 'CARD' || !sub?.paymentMethod)
                                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                )}
                            >
                                <div className={cn('p-1.5 rounded-lg', (sub?.paymentMethod === 'CARD' || !sub?.paymentMethod) ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-400')}>
                                    <CreditCard size={14} />
                                </div>
                                <div>
                                    <p className="text-[11px] font-bold text-slate-900 dark:text-white">Carte bancaire</p>
                                    <p className="text-[9px] text-slate-400">Prélèvement automatique</p>
                                </div>
                                {(sub?.paymentMethod === 'CARD' || !sub?.paymentMethod) && (
                                    <Check size={12} className="ml-auto text-primary-500" />
                                )}
                            </button>
                            <button
                                onClick={async () => {
                                    if (!currentUser?.workspaceId) return;
                                    try {
                                        await api.updateSaasSubscription(currentUser.workspaceId, { paymentMethod: 'WIRE_TRANSFER' });
                                        success('Mode de paiement mis à jour : Virement');
                                        fetchSaasUsage();
                                    } catch { error('Erreur lors de la mise à jour'); }
                                }}
                                className={cn(
                                    'flex items-center gap-2 p-2.5 rounded-lg border-2 transition-all text-left',
                                    sub?.paymentMethod === 'WIRE_TRANSFER'
                                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                )}
                            >
                                <div className={cn('p-1.5 rounded-lg', sub?.paymentMethod === 'WIRE_TRANSFER' ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-400')}>
                                    <FileText size={14} />
                                </div>
                                <div>
                                    <p className="text-[11px] font-bold text-slate-900 dark:text-white">Virement bancaire</p>
                                    <p className="text-[9px] text-slate-400">Sur facture éditée</p>
                                </div>
                                {sub?.paymentMethod === 'WIRE_TRANSFER' && (
                                    <Check size={12} className="ml-auto text-primary-500" />
                                )}
                            </button>
                        </div>

                        {/* Détails carte */}
                        {(sub?.paymentMethod === 'CARD' || !sub?.paymentMethod) && (
                            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2.5">
                                <div className="flex items-center gap-2 mb-2">
                                    <CreditCard size={14} className="text-primary-500" />
                                    <span className="text-[10px] font-bold text-slate-900 dark:text-white uppercase tracking-wider">Informations de carte</span>
                                </div>
                                {cardInfo?.hasCard ? (
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <div className="flex items-center gap-1.5 px-2 py-1 bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600">
                                                <span className="text-[10px] font-bold text-slate-900 dark:text-white uppercase">{cardInfo.brand}</span>
                                                <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">•••• {cardInfo.last4}</span>
                                                <span className="text-[9px] text-slate-400 ml-1">{String(cardInfo.expMonth).padStart(2, '0')}/{cardInfo.expYear}</span>
                                            </div>
                                            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 font-bold uppercase border border-emerald-200 dark:border-emerald-900/50">Active</span>
                                        </div>
                                        <Button variant="outline" size="sm" className="text-[9px]" onClick={handleOpenStripePortal}>
                                            Modifier
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="text-center py-3">
                                        <p className="text-[10px] text-slate-400 mb-2">Aucune carte enregistrée</p>
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            className="text-[9px] font-bold uppercase"
                                            onClick={handleAddStripeCard}
                                        >
                                            <CreditCard size={10} className="mr-1" />
                                            Ajouter une carte
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Détails virement */}
                        {sub?.paymentMethod === 'WIRE_TRANSFER' && (
                            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                                <div className="flex items-center gap-2 mb-2">
                                    <FileText size={14} className="text-primary-500" />
                                    <span className="text-[10px] font-bold text-slate-900 dark:text-white uppercase tracking-wider">Paiement par virement</span>
                                </div>
                                <p className="text-[10px] text-slate-500 leading-relaxed">
                                    Les factures vous seront envoyées par email chaque mois. Réglez-les par virement bancaire aux coordonnées suivantes :
                                </p>
                                <div className="grid grid-cols-2 gap-2 mt-2">
                                    <div className="p-2 bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600">
                                        <p className="text-[8px] font-bold uppercase text-slate-400 tracking-wider mb-0.5">IBAN</p>
                                        <p className="text-[10px] font-mono font-bold text-slate-900 dark:text-white">FR76 XXXX XXXX XXXX</p>
                                    </div>
                                    <div className="p-2 bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600">
                                        <p className="text-[8px] font-bold uppercase text-slate-400 tracking-wider mb-0.5">BIC</p>
                                        <p className="text-[10px] font-mono font-bold text-slate-900 dark:text-white">XXXXFRPP</p>
                                    </div>
                                    <div className="p-2 bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600 col-span-2">
                                        <p className="text-[8px] font-bold uppercase text-slate-400 tracking-wider mb-0.5">Bénéficiaire</p>
                                        <p className="text-[10px] font-bold text-slate-900 dark:text-white">ArtiLinK SAS</p>
                                    </div>
                                </div>
                                <p className="text-[9px] text-amber-600 dark:text-amber-400 font-medium mt-1 flex items-center gap-1">
                                    <AlertTriangle size={9} />
                                    Délai de paiement : 30 jours à réception de facture
                                </p>
                            </div>
                        )}
                    </div>
                </Card>

                {/* Usage Allax */}
                {allaxUsage && (
                    <Card>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 uppercase tracking-wider">Usage du cycle</h3>
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50">
                                <span className="text-[11px] font-medium text-slate-500">Contacts Standard consommés</span>
                                <span className="text-xs font-black text-slate-900 dark:text-white">{allaxUsage.used.standardLeads.toLocaleString('fr')}</span>
                            </div>
                            <div className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50">
                                <span className="text-[11px] font-medium text-slate-500">Contacts Max consommés</span>
                                <span className="text-xs font-black text-slate-900 dark:text-white">{allaxUsage.used.maxLeads.toLocaleString('fr')}</span>
                            </div>
                            {allaxUsage.overage.totalEur > 0 && (
                                <div className="flex items-center justify-between p-2 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-900/50">
                                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">Coût PAYG</span>
                                    <span className="text-xs font-black text-amber-600 dark:text-amber-400">€{allaxUsage.overage.totalEur.toFixed(2)}</span>
                                </div>
                            )}
                        </div>
                    </Card>
                )}

                {/* Utilisateurs invités */}
                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 uppercase tracking-wider">Utilisateurs de votre espace</h3>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50">
                            <span className="text-[11px] font-bold text-slate-900 dark:text-white">Total utilisateurs</span>
                            <span className="text-sm font-black text-slate-900 dark:text-white">{users?.totalUsers || 0}</span>
                        </div>
                        {users?.breakdown?.map((b: any) => (
                            <div key={b.role} className="flex items-center justify-between px-2 py-1.5">
                                <div className="flex items-center gap-2">
                                    <Users size={12} className="text-slate-400" />
                                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wide">{b.role}</span>
                                </div>
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{b.count}</span>
                            </div>
                        ))}
                    </div>
                </Card>

                {/* Suivi facturation */}
                <Card>
                    <div className="flex items-center justify-between mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Suivi de facturation</h3>
                        <div className="flex items-center gap-2">
                            {billing?.overdueCount > 0 && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 uppercase flex items-center gap-0.5">
                                    <AlertTriangle size={8} /> {billing.overdueCount} en retard
                                </span>
                            )}
                            <span className="text-[10px] text-slate-400 font-bold">{billing?.totalPending?.toLocaleString('fr-FR') || 0} € en attente</span>
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        {billing?.recentInvoices?.length === 0 && (
                            <p className="text-[11px] text-slate-400 text-center py-4">Aucune facture SaaS.</p>
                        )}
                        {billing?.recentInvoices?.slice(0, 6).map((inv: any) => {
                            const invSt = INV_STATUS_MAP[inv.status] || INV_STATUS_MAP.PENDING;
                            return (
                                <div key={inv.id} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50 transition-all">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1 bg-white dark:bg-slate-700 rounded shadow-sm"><FileText size={12} className="text-slate-400" /></div>
                                        <div>
                                            <div className="flex items-center gap-1.5">
                                                <p className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">{inv.number}</p>
                                                <span className={`text-[8px] font-bold px-1 py-0.5 rounded-full uppercase ${invSt.bg} ${invSt.color}`}>{invSt.label}</span>
                                            </div>
                                            <p className="text-[9px] text-slate-400 mt-0.5">{inv.workflowCount} workflow{inv.workflowCount > 1 ? 's' : ''} · {new Date(inv.periodStart).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })}</p>
                                        </div>
                                    </div>
                                    <span className="text-xs font-black text-slate-900 dark:text-white">{inv.totalAmount?.toLocaleString('fr-FR')} €</span>
                                </div>
                            );
                        })}
                    </div>
                    {billing?.totalPaid > 0 && (
                        <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Total réglé</span>
                            <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{billing.totalPaid.toLocaleString('fr-FR')} €</span>
                        </div>
                    )}
                </Card>
            </div>
        );
    };

    // --- STRUCTURE PRINCIPALE ---

    const tabs = [
        { id: 'general', label: 'Général', icon: Sliders },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'security', label: 'Sécurité', icon: Lock },
        { id: 'integrations', label: 'Intégrations', icon: Globe },
        { id: 'import', label: 'Importation Données', icon: Database },
        { id: 'usage', label: 'Usages & Abonnement', icon: CreditCard },
        // Hypothèses solaires — réservé aux administrateurs (ADMIN / SUPER_ADMIN).
        ...(isAdmin ? [{ id: 'solar', label: t('solar.settings.title'), icon: Sun }] : []),
    ];

    return (
        <div className="space-y-4 relative animate-fadeIn">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <SettingsIcon size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Paramètres
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                                Configuration Système
                            </p>
                        </div>
                    </div>
                }
            />

            <div className="flex flex-col md:flex-row gap-4 max-w-7xl mx-auto px-4 mt-4">
                {/* Navigation Latérale */}
                <div className="w-full md:w-52 space-y-0.5">
                    {tabs.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer font-bold text-[11px] uppercase tracking-wide transition-all duration-200
                        ${activeTab === item.id
                                    ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 border border-primary-100 dark:border-primary-900/50'
                                    : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-900/50 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'}
                    `}
                        >
                            <item.icon size={14} className={activeTab === item.id ? 'text-primary-600 dark:text-primary-500' : 'text-slate-400 dark:text-slate-600'} />
                            {item.label}
                        </button>
                    ))}
                </div>

                {/* Contenu Dynamique */}
                <div className="flex-1 min-h-[500px]">
                    {activeTab === 'general' && renderGeneral()}
                    {activeTab === 'notifications' && renderNotifications()}
                    {activeTab === 'security' && renderSecurity()}
                    {activeTab === 'integrations' && renderIntegrations()}
                    {activeTab === 'import' && renderImport()}
                    {activeTab === 'usage' && renderUsage()}
                    {activeTab === 'solar' && isAdmin && <SolarSettings />}
                </div>
            </div>
            {/* Modal de configuration 2FA */}
            <Modal
                isOpen={is2FAModalOpen}
                onClose={() => setIs2FAModalOpen(false)}
                title={setupStep === 'disable-password' ? "Désactiver la 2FA" : "Configuration de la 2FA"}
            >
                <div className="space-y-6 flex flex-col items-center py-4">
                    {setupStep === 'password' ? (
                        <div className="w-full space-y-3">
                            <p className="text-[11px] text-slate-500 text-center">
                                Pour des raisons de sécurité, veuillez confirmer votre mot de passe pour continuer la configuration de la 2FA.
                            </p>
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">Votre mot de passe</label>
                                <input
                                    type="password"
                                    placeholder="••••••••"
                                    className="w-full px-2 py-1.5 h-8 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                    value={confirmationPassword}
                                    onChange={(e) => setConfirmationPassword(e.target.value)}
                                    autoFocus
                                />
                            </div>
                            <Button
                                className="w-full h-8 text-[11px]"
                                onClick={handleConfirmPasswordFor2FA}
                                disabled={!confirmationPassword || isVerifying2FA}
                            >
                                {isVerifying2FA ? <Loader2 className="animate-spin mr-2" size={14} /> : null}
                                {isVerifying2FA ? "Vérification..." : "Continuer"}
                            </Button>
                        </div>
                    ) : setupStep === 'disable-password' ? (
                        <div className="w-full space-y-3 animate-fadeIn">
                            <p className="text-[11px] text-red-600 dark:text-red-400 text-center font-bold">
                                Attention : Désactiver l'authentification à deux facteurs réduira la sécurité de votre compte.
                            </p>
                            <p className="text-[10px] text-slate-500 text-center">
                                Veuillez confirmer votre mot de passe pour désactiver cette protection.
                            </p>
                            <div>
                                <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-700 dark:text-slate-300 mb-1">Votre mot de passe</label>
                                <input
                                    type="password"
                                    placeholder="••••••••"
                                    className="w-full px-2 py-1.5 h-8 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                    value={confirmationPassword}
                                    onChange={(e) => setConfirmationPassword(e.target.value)}
                                    autoFocus
                                />
                            </div>
                            <Button
                                className="w-full h-8 text-[11px] bg-red-600 hover:bg-red-700 text-white"
                                onClick={handleConfirmDisable2FA}
                                disabled={!confirmationPassword || isVerifying2FA}
                            >
                                {isVerifying2FA ? <Loader2 className="animate-spin mr-2" size={14} /> : null}
                                {isVerifying2FA ? "Désactivation..." : "Confirmer la désactivation"}
                            </Button>
                        </div>
                    ) : (
                        <>
                            <p className="text-sm text-slate-500 text-center animate-fadeIn">
                                Scannez ce QR Code avec votre application d'authentification (Google Authenticator, Microsoft Authenticator, Authy, etc.).
                            </p>

                            <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-200 animate-fadeIn">
                                {totpUri && (
                                    <QRCodeCanvas
                                        value={totpUri}
                                        size={200}
                                        level="H"
                                        includeMargin={true}
                                    />
                                )}
                            </div>

                            <div className="w-full space-y-3 animate-fadeIn">
                                <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1 text-center">Code de vérification</label>
                                    <input
                                        type="text"
                                        maxLength={6}
                                        placeholder="000 000"
                                        className="w-full px-2 py-1.5 h-8 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-slate-100 text-center text-[12px] font-mono tracking-widest focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                        value={twoFactorCode}
                                        onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                                        autoFocus
                                    />
                                </div>

                                <Button
                                    className="w-full h-8 text-[11px]"
                                    onClick={handleVerifyAndEnable2FA}
                                    disabled={twoFactorCode.length !== 6 || isVerifying2FA}
                                >
                                    {isVerifying2FA ? <Loader2 className="animate-spin mr-2" size={14} /> : null}
                                    {isVerifying2FA ? "Vérification..." : "Vérifier et Activer"}
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            </Modal>

            <Drawer
                isOpen={isIntegrationDrawerOpen}
                onClose={() => setIsIntegrationDrawerOpen(false)}
                title={`Configuration : ${selectedIntegration?.name}`}
                width="max-w-md"
            >
                <div className="space-y-6">
                    <div className="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 transition-colors">
                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 shadow-sm text-primary-600">
                            {selectedIntegration?.icon && <selectedIntegration.icon size={24} />}
                        </div>
                        <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">{selectedIntegration?.name}</h4>
                            <p className="text-[11px] text-slate-500 leading-tight">{selectedIntegration?.desc}</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        {/* Pappers / DocuSign / Yousign / OnOff / Aircall / Outlook Form */}
                        {['DocuSign', 'Yousign', 'OnOff Business', 'Aircall', 'Outlook'].includes(selectedIntegration?.name) && (
                            <div className="space-y-4 animate-fadeIn">
                                {['DocuSign', 'Yousign', 'OnOff Business', 'Aircall'].includes(selectedIntegration?.name) && (
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">
                                            {['OnOff Business', 'Aircall'].includes(selectedIntegration?.name) ? 'Identifiant Service / API Key' : 'Clé API (Token)'}
                                        </label>
                                        <input
                                            type="password"
                                            placeholder="votre_cle_ici"
                                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                            value={integrationForm.apiKey}
                                            onChange={(e) => setIntegrationForm({ ...integrationForm, apiKey: e.target.value })}
                                        />
                                    </div>
                                )}

                                {['OnOff Business', 'Aircall', 'Outlook', 'DocuSign', 'Yousign'].includes(selectedIntegration?.name) && (
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">
                                            {selectedIntegration?.name === 'Outlook' ? 'Client Secret' : 'API Secret (Password)'}
                                        </label>
                                        <input
                                            type="password"
                                            placeholder="votre_secret_ici"
                                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                            value={integrationForm.apiSecret}
                                            onChange={(e) => setIntegrationForm({ ...integrationForm, apiSecret: e.target.value })}
                                        />
                                    </div>
                                )}

                                {selectedIntegration?.name === 'Outlook' && (
                                    <>
                                        <div>
                                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Client ID (Application ID)</label>
                                            <input
                                                type="text"
                                                placeholder="00000000-0000-0000-0000-000000000000"
                                                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                                value={integrationForm.clientId}
                                                onChange={(e) => setIntegrationForm({ ...integrationForm, clientId: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Tenant ID (Directory ID)</label>
                                            <input
                                                type="text"
                                                placeholder="common ou ID spécifique"
                                                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                                value={integrationForm.tenantId}
                                                onChange={(e) => setIntegrationForm({ ...integrationForm, tenantId: e.target.value })}
                                            />
                                        </div>
                                    </>
                                )}

                                {['DocuSign', 'Yousign'].includes(selectedIntegration?.name) && (
                                    <div className="flex items-center justify-between p-3 bg-amber-50 dark:bg-amber-900/10 rounded-lg border border-amber-100 dark:border-amber-900/30 transition-colors">
                                        <div>
                                            <p className="text-xs font-bold text-amber-700 dark:text-amber-400">Mode Sandbox</p>
                                            <p className="text-[10px] text-amber-600 dark:text-amber-500">Utiliser l'environnement de test.</p>
                                        </div>
                                        <label className="relative inline-flex items-center cursor-pointer scale-90">
                                            <input
                                                type="checkbox"
                                                checked={integrationForm.sandbox}
                                                onChange={() => setIntegrationForm({ ...integrationForm, sandbox: !integrationForm.sandbox })}
                                                className="sr-only peer"
                                            />
                                            <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500 transition-all"></div>
                                        </label>
                                    </div>
                                )}
                            </div>
                        )}

                        {selectedIntegration?.name === 'Teams' && (
                            <div className="space-y-4 animate-fadeIn">
                                <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">URL du Webhook Teams</label>
                                    <input
                                        type="text"
                                        placeholder="https://outlook.office.com/webhook/..."
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                        value={integrationForm.webhookUrl}
                                        onChange={(e) => setIntegrationForm({ ...integrationForm, webhookUrl: e.target.value })}
                                    />
                                    <p className="text-[10px] text-slate-400 mt-2 italic">Note : Nécessaire pour les notifications automatisées.</p>
                                </div>
                            </div>
                        )}

                        {selectedIntegration?.name === 'Outlook' && (
                            <Card className="bg-primary-50 dark:bg-primary-900/10 border-primary-100 dark:border-primary-900/30 p-4">
                                <p className="text-xs text-primary-700 dark:text-primary-300 leading-relaxed mb-3">
                                    En plus de l'application, chaque utilisateur doit autoriser ArtiLinK à accéder à son compte Microsoft 365.
                                </p>
                                <Button 
                                    className="w-full h-9 flex items-center justify-center gap-2 font-black uppercase tracking-widest text-[10px]"
                                    variant={selectedIntegration.status === 'connected' ? 'outline' : 'primary'}
                                    onClick={async () => {
                                        if (!currentUser?.workspaceId) return;
                                        try {
                                            const { url } = await api.connectOutlookCalendar(currentUser.workspaceId);
                                            window.location.href = url;
                                        } catch (err) {
                                            error("Impossible d'initier la connexion Microsoft");
                                        }
                                    }}
                                >
                                    <Mail size={14} className="mr-1" />
                                    {selectedIntegration.status === 'connected' ? 'Changer de compte Microsoft' : 'Se connecter avec Microsoft'}
                                </Button>
                            </Card>
                        )}

                        {selectedIntegration?.name === 'Gmail' && (
                            <Card className="bg-primary-50 dark:bg-primary-900/10 border-primary-100 dark:border-primary-900/30 p-4">
                                <p className="text-xs text-primary-700 dark:text-primary-300 leading-relaxed mb-3">
                                    Autorisez le CRM à lire et envoyer des emails depuis votre compte Gmail.
                                </p>
                                <Button
                                    className="w-full h-9 flex items-center justify-center gap-2 font-black uppercase tracking-widest text-[10px]"
                                    variant={selectedIntegration.status === 'connected' ? 'outline' : 'primary'}
                                    onClick={async () => {
                                        try {
                                            const { url } = await api.getGmailAuthUrl();
                                            window.location.href = url;
                                        } catch (err) {
                                            error("Impossible d'initier la connexion Gmail");
                                        }
                                    }}
                                >
                                    <Mail size={14} className="mr-1" />
                                    {selectedIntegration.status === 'connected' ? 'Changer de compte Google' : 'Se connecter avec Google'}
                                </Button>
                            </Card>
                        )}

                        {selectedIntegration?.name === 'WhatsApp Business' && (
                            <div className="space-y-4 animate-fadeIn">
                                <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Token d'accès permanent</label>
                                    <input
                                        type="password"
                                        placeholder="EAAx..."
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                        value={integrationForm.accessToken || ''}
                                        onChange={(e) => setIntegrationForm({ ...integrationForm, accessToken: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">ID du numéro de téléphone</label>
                                    <input
                                        type="text"
                                        placeholder="123456789012345"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                        value={integrationForm.phoneNumberId || ''}
                                        onChange={(e) => setIntegrationForm({ ...integrationForm, phoneNumberId: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Numéro de téléphone</label>
                                    <input
                                        type="text"
                                        placeholder="+33612345678"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                        value={integrationForm.phoneNumber || ''}
                                        onChange={(e) => setIntegrationForm({ ...integrationForm, phoneNumber: e.target.value })}
                                    />
                                </div>

                                {/* ── BullChat Baileys section ── */}
                                <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-1.5">
                                        <MessageSquare size={12} />
                                        Connexion WhatsApp Web (Baileys)
                                    </h4>

                                    {/* Status badge */}
                                    <div className="flex items-center justify-between mb-3">
                                        <span className="text-[11px] text-slate-500 font-medium">Statut</span>
                                        {bullchatStatus.connected ? (
                                            <span className="flex items-center gap-1 text-[9px] font-bold text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-1.5 py-0.5 rounded-full border border-green-200 dark:border-green-900/30 uppercase">
                                                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                                                Connecté
                                            </span>
                                        ) : bullchatStatus.pairingCode ? (
                                            <span className="flex items-center gap-1 text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-1.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-900/30 uppercase">
                                                <Loader2 size={10} className="animate-spin" />
                                                En attente de scan
                                            </span>
                                        ) : bullchatStatus.lastError ? (
                                            <span className="flex items-center gap-1 text-[9px] font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-1.5 py-0.5 rounded-full border border-red-200 dark:border-red-900/30 uppercase">
                                                Erreur
                                            </span>
                                        ) : (
                                            <span className="text-[9px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 uppercase">
                                                Déconnecté
                                            </span>
                                        )}
                                    </div>

                                    {/* QR Code */}
                                    {bullchatStatus.pairingCode && !bullchatStatus.connected && (
                                        <div className="flex flex-col items-center py-3 animate-fadeIn">
                                            <div className="p-2 bg-white rounded-xl shadow-sm border border-slate-200 mb-2">
                                                <QRCodeCanvas
                                                    value={bullchatStatus.pairingCode}
                                                    size={180}
                                                    level="M"
                                                />
                                            </div>
                                            <p className="text-[10px] text-slate-500 text-center max-w-[240px]">
                                                Scannez ce QR code avec WhatsApp sur votre téléphone pour connecter l'assistant.
                                            </p>
                                        </div>
                                    )}

                                    {/* Connected info */}
                                    {bullchatStatus.connected && bullchatStatus.phoneNumber && (
                                        <div className="p-2.5 bg-green-50 dark:bg-green-900/10 rounded-lg border border-green-100 dark:border-green-900/30 mb-3">
                                            <p className="text-[11px] font-bold text-green-700 dark:text-green-400">
                                                Connecté en tant que {bullchatStatus.phoneNumber}
                                            </p>
                                        </div>
                                    )}

                                    {/* Error */}
                                    {bullchatStatus.lastError && !bullchatStatus.connected && (
                                        <div className="p-2.5 bg-red-50 dark:bg-red-900/10 rounded-lg border border-red-100 dark:border-red-900/30 mb-3">
                                            <p className="text-[10px] text-red-600 dark:text-red-400">
                                                {bullchatStatus.lastError}
                                            </p>
                                        </div>
                                    )}

                                    {/* Start / Stop buttons */}
                                    <div className="flex gap-2">
                                        {!bullchatStatus.connected ? (
                                            <Button
                                                variant="primary"
                                                className="flex-1 h-8 text-[10px] font-bold uppercase"
                                                onClick={async () => {
                                                    try {
                                                        await api.startBullChat(
                                                            currentUser?.workspaceId || '',
                                                            integrationForm.phoneNumber || undefined
                                                        );
                                                        success('Connexion WhatsApp initiée…');
                                                    } catch (err: any) {
                                                        error(err?.message || 'Échec de la connexion');
                                                    }
                                                }}
                                            >
                                                <MessageSquare size={12} className="mr-1" />
                                                Connecter
                                            </Button>
                                        ) : (
                                            <Button
                                                variant="outline"
                                                className="flex-1 h-8 text-[10px] font-bold uppercase text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                onClick={async () => {
                                                    try {
                                                        await api.stopBullChat();
                                                        success('WhatsApp déconnecté');
                                                    } catch (err: any) {
                                                        error(err?.message || 'Échec de la déconnexion');
                                                    }
                                                }}
                                            >
                                                Déconnecter
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {selectedIntegration?.name === 'Calendly' && (
                            <div className="space-y-4 animate-fadeIn">
                                <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Clé secrète du webhook Calendly</label>
                                    <input
                                        type="password"
                                        placeholder="Votre clé de signature Calendly"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-primary-500 outline-none transition-all"
                                        value={integrationForm.webhookSecret || ''}
                                        onChange={(e) => setIntegrationForm({ ...integrationForm, webhookSecret: e.target.value })}
                                    />
                                </div>
                                {integrationForm.webhookUrl && (
                                    <div className="p-3 bg-blue-50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-900/30">
                                        <p className="text-[10px] font-bold text-blue-700 dark:text-blue-400 mb-1">URL du webhook à copier dans Calendly :</p>
                                        <div className="flex gap-2 items-center">
                                            <input
                                                type="text"
                                                readOnly
                                                value={integrationForm.webhookUrl}
                                                className="flex-1 px-2 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[10px] text-slate-900 dark:text-slate-100 font-mono outline-none"
                                                onClick={(e) => (e.target as HTMLInputElement).select()}
                                            />
                                            <Button
                                                variant="outline"
                                                className="h-7 text-[10px] whitespace-nowrap"
                                                onClick={() => {
                                                    navigator.clipboard.writeText(integrationForm.webhookUrl);
                                                    success("URL copiée !");
                                                }}
                                            >
                                                Copier
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {selectedIntegration?.name === 'Google Drive' && (
                            <Card className="bg-primary-50 dark:bg-primary-900/10 border-primary-100 dark:border-primary-900/30 p-4">
                                <p className="text-xs text-primary-700 dark:text-primary-300 leading-relaxed mb-3">
                                    Autorisez le CRM à accéder à vos fichiers Google Drive.
                                </p>
                                <Button
                                    className="w-full h-9 flex items-center justify-center gap-2 font-black uppercase tracking-widest text-[10px]"
                                    variant={selectedIntegration.status === 'connected' ? 'outline' : 'primary'}
                                    onClick={async () => {
                                        try {
                                            const { url } = await api.getDriveAuthUrl();
                                            window.location.href = url;
                                        } catch (err) {
                                            error("Impossible d'initier la connexion Google Drive");
                                        }
                                    }}
                                >
                                    <HardDrive size={14} className="mr-1" />
                                    {selectedIntegration.status === 'connected' ? 'Changer de compte Google' : 'Se connecter avec Google'}
                                </Button>
                            </Card>
                        )}

                        {['OnOff Business', 'Aircall'].includes(selectedIntegration?.name) && (
                            <div className="p-3 bg-emerald-50 dark:bg-emerald-900/10 rounded-lg border border-emerald-100 dark:border-emerald-900/30 transition-colors">
                                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Webhook Actif</p>
                                <p className="text-[10px] text-emerald-600 dark:text-emerald-500 mt-1">
                                    Les appels et SMS sont synchronisés automatiquement via les webhooks backend.
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="pt-6 border-t border-slate-200 dark:border-slate-800 transition-colors flex gap-2">
                        <Button
                            variant="primary"
                            className="flex-1 h-9 uppercase font-black text-[11px] tracking-widest"
                            onClick={async () => {
                                if (!currentUser?.workspaceId || !selectedIntegration) return;
                                
                                // Validation basique
                                if (['DocuSign', 'Yousign', 'OnOff Business', 'Aircall'].includes(selectedIntegration.name) && !integrationForm.apiKey) {
                                    error(`La clé API pour ${selectedIntegration.name} est obligatoire.`);
                                    return;
                                }

                                if (selectedIntegration.name === 'Teams' && !integrationForm.webhookUrl) {
                                    error("L'URL du Webhook Teams est obligatoire.");
                                    return;
                                }

                                if (selectedIntegration.name === 'WhatsApp Business') {
                                    if (!integrationForm.accessToken) {
                                        error("Le token d'accès WhatsApp est obligatoire.");
                                        return;
                                    }
                                    if (!integrationForm.phoneNumberId) {
                                        error("L'ID du numéro de téléphone WhatsApp est obligatoire.");
                                        return;
                                    }
                                    if (!integrationForm.phoneNumber) {
                                        error("Le numéro de téléphone WhatsApp est obligatoire.");
                                        return;
                                    }
                                }

                                if (selectedIntegration.name === 'Calendly' && !integrationForm.webhookSecret) {
                                    error("La clé secrète du webhook Calendly est obligatoire.");
                                    return;
                                }

                                setIsSaving(true);
                                try {
                                    if (selectedIntegration.name === 'Teams') {
                                        await api.upsertTeamsWebhook(currentUser.workspaceId, integrationForm.webhookUrl);
                                    } else if (['DocuSign', 'Yousign'].includes(selectedIntegration.name)) {
                                        await api.configureSignatureProvider({
                                            provider: selectedIntegration.name.toLowerCase() as any,
                                            apiKey: integrationForm.apiKey,
                                            apiSecret: integrationForm.apiSecret,
                                            sandbox: integrationForm.sandbox,
                                            isDefault: true,
                                            workspaceId: currentUser.workspaceId
                                        });
                                    } else if (selectedIntegration.name === 'Pappers') {
                                        await api.upsertPappersConfig(currentUser.workspaceId, integrationForm.apiKey);
                                    } else if (['OnOff Business', 'Aircall'].includes(selectedIntegration.name)) {
                                        await api.upsertTelephonyConfig(currentUser.workspaceId, {
                                            provider: selectedIntegration.name === 'Aircall' ? 'aircall' : 'onoff',
                                            apiKey: integrationForm.apiKey,
                                            apiSecret: integrationForm.apiSecret,
                                            isActive: true
                                        });
                                    } else if (selectedIntegration.name === 'Outlook') {
                                        await api.upsertOutlookConfig(currentUser.workspaceId, {
                                            clientId: integrationForm.clientId,
                                            clientSecret: integrationForm.apiSecret,
                                            tenantId: integrationForm.tenantId,
                                            isActive: true
                                        });
                                    } else if (selectedIntegration.name === 'WhatsApp Business') {
                                        await api.upsertWhatsAppConfig(currentUser.workspaceId, {
                                            accessToken: integrationForm.accessToken,
                                            phoneNumberId: integrationForm.phoneNumberId,
                                            phoneNumber: integrationForm.phoneNumber,
                                            isActive: true,
                                        });
                                    } else if (selectedIntegration.name === 'Calendly') {
                                        await api.upsertCalendlyConfig(currentUser.workspaceId, integrationForm.webhookSecret);
                                    }
                                    
                                    success(`${selectedIntegration.name} configuré et sauvegardé !`);
                                    fetchIntegrations(); // Refresh statuses
                                    setIsIntegrationDrawerOpen(false);
                                } catch (err: any) {
                                    error(`Échec de la sauvegarde : ${err.message || "Inconnue"}`);
                                } finally {
                                    setIsSaving(false);
                                }
                            }}
                            disabled={isSaving}
                        >
                            {isSaving ? <Loader2 className="animate-spin mr-2" size={14} /> : null}
                            Sauvegarder la configuration
                        </Button>
                        <Button
                            variant="outline"
                            className="h-9 uppercase font-black text-[11px] tracking-widest"
                            onClick={() => setIsIntegrationDrawerOpen(false)}
                        >
                            Annuler
                        </Button>
                    </div>
                </div>
            </Drawer>
        </div>
    );
};