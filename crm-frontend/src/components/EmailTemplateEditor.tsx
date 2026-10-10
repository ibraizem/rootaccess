import React, { useState, useRef, useEffect } from 'react';
import api from '../services/api';
import { createPortal } from 'react-dom';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import {
    Type,
    Code,
    Eye,
    Edit3,
    Save,
    X,
    Variable,
    Smartphone,
    Monitor,
    Mail,
    Wand2,
    Sparkles,
    Palette,
    Upload,
    Building2
} from 'lucide-react';

interface EmailTemplateEditorProps {
    template?: {
        id?: string;
        name: string;
        subject: string;
        htmlContent: string;
        textContent?: string;
        brandConfig?: {
            companyName?: string;
            logoUrl?: string;
            primaryColor?: string;
        };
    };
    onSave: (template: { 
        name: string; 
        subject: string; 
        htmlContent: string; 
        textContent?: string;
        brandConfig?: {
            companyName?: string;
            logoUrl?: string;
            primaryColor?: string;
        };
    }) => void;
    onCancel: () => void;
}

const TEMPLATE_VARIABLES = [
    { key: '{{contactName}}', label: 'Nom du contact' },
    { key: '{{company}}', label: 'Entreprise' },
    { key: '{{email}}', label: 'Email' },
    { key: '{{firstName}}', label: 'Prénom' },
    { key: '{{lastName}}', label: 'Nom' },
    { key: '{{campaignName}}', label: 'Nom campagne' },
    { key: '{{appointmentDate}}', label: 'Date du RDV' },
    { key: '{{appointmentTime}}', label: 'Heure du RDV' },
    { key: '{{unsubscribeLink}}', label: 'Lien désinscription' },
];

export const EmailTemplateEditor: React.FC<EmailTemplateEditorProps> = ({
    template,
    onSave,
    onCancel,
}) => {
    const [name, setName] = useState(template?.name || '');
    const [subject, setSubject] = useState(template?.subject || '');
    const [htmlContent, setHtmlContent] = useState(template?.htmlContent || '');
    const [textContent, setTextContent] = useState(template?.textContent || '');
    const [editMode, setEditMode] = useState<'html' | 'text'>(template?.textContent && !template?.htmlContent ? 'text' : 'html');
    const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
    const [showVariables, setShowVariables] = useState(false);
    const [showBrandConfig, setShowBrandConfig] = useState(false);

    // Configuration de marque (Client)
    const [companyName, setCompanyName] = useState(template?.brandConfig?.companyName || '');
    const [logoUrl, setLogoUrl] = useState(template?.brandConfig?.logoUrl || '');
    const [primaryColor, setPrimaryColor] = useState(template?.brandConfig?.primaryColor || '#2563eb');

    useEffect(() => {
        // Si les champs sont vides, on tente de récupérer les infos du workspace
        const fetchWorkspaceInfo = async () => {
            try {
                const workspace = await api.getWorkspace();
                if (workspace) {
                    if (!companyName) setCompanyName(workspace.name);
                    if (!logoUrl && workspace.logo) setLogoUrl(workspace.logo);
                }
            } catch (error) {
                console.error("Failed to fetch workspace branding", error);
            }
        };

        fetchWorkspaceInfo();
    }, []);

    const editorRef = useRef<HTMLTextAreaElement>(null);

    // Fonction pour générer le wrapper professionnel personnalisé
    const wrapInProLayout = (content: string) => {
        const safeText = content
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\n/g, '<br/>');

        const color = primaryColor || '#2563eb';
        const brand = companyName || 'Votre Entreprise';

        return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; }
    .wrapper { background-color: #f8fafc; padding: 40px 20px; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
    .header { background-color: ${color}; padding: 40px 32px; text-align: center; }
    .header img { max-height: 48px; margin-bottom: 12px; }
    .header h1 { color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.025em; }
    .content { padding: 48px 40px; color: #334155; line-height: 1.8; font-size: 16px; }
    .footer { background-color: #f1f5f9; padding: 32px; text-align: center; font-size: 13px; color: #64748b; }
    .footer a { color: ${color}; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        ${logoUrl ? `<img src="${logoUrl}" alt="${brand}" />` : `<h1>${brand}</h1>`}
      </div>
      <div class="content">
        ${safeText || '<p style="color:#94a3b8; font-style:italic;">Commencez à rédiger votre message...</p>'}
      </div>
      <div class="footer">
        <p>Ce message vous a été envoyé par <strong>${brand}</strong>.</p>
        <p style="margin-top: 12px;">
          <a href="{{unsubscribeLink}}">Gérer vos préférences de communication</a>
        </p>
        <p style="margin-top: 24px; color: #94a3b8;">Envoyé via ArtiLinK OS</p>
      </div>
    </div>
  </div>
</body>
</html>`;
    };

    const insertVariable = (variable: string) => {
        if (editorRef.current) {
            const currentContent = editMode === 'html' ? htmlContent : textContent;
            const start = editorRef.current.selectionStart;
            const end = editorRef.current.selectionEnd;
            const newContent = currentContent.substring(0, start) + variable + currentContent.substring(end);
            
            if (editMode === 'html') {
                setHtmlContent(newContent);
            } else {
                setTextContent(newContent);
            }
            
            setShowVariables(false);

            setTimeout(() => {
                if (editorRef.current) {
                    editorRef.current.focus();
                    editorRef.current.setSelectionRange(start + variable.length, start + variable.length);
                }
            }, 0);
        }
    };

    const handleSave = () => {
        if (!name.trim() || !subject.trim()) {
            alert('Le nom et le sujet sont requis');
            return;
        }

        let finalHtml = htmlContent;
        if (editMode === 'text') {
            finalHtml = wrapInProLayout(textContent);
        }

        onSave({ 
            name, 
            subject, 
            htmlContent: finalHtml, 
            textContent,
            brandConfig: {
                companyName,
                logoUrl,
                primaryColor
            }
        });
    };

    const getPreviewHtml = () => {
        let content = editMode === 'html' ? htmlContent : wrapInProLayout(textContent);
        
        return content
            .replace(/\{\{contactName\}\}/g, 'Jean Dupont')
            .replace(/\{\{company\}\}/g, 'Acme Corp')
            .replace(/\{\{email\}\}/g, 'jean@acme.com')
            .replace(/\{\{firstName\}\}/g, 'Jean')
            .replace(/\{\{lastName\}\}/g, 'Dupont')
            .replace(/\{\{campaignName\}\}/g, 'Campagne Q1 2026')
            .replace(/\{\{appointmentDate\}\}/g, 'Jeudi 4 septembre 2025')
            .replace(/\{\{appointmentTime\}\}/g, '14:30')
            .replace(/\{\{unsubscribeLink\}\}/g, '#');
    };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <div className="relative bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-7xl h-[94vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center text-white shadow-lg shadow-primary-500/20">
                            <Mail size={16} />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-none">
                                {template?.id ? 'Modifier le template' : 'Nouveau template email'}
                            </h2>
                            <p className="text-[10px] text-slate-500 font-medium mt-1 uppercase tracking-wider">ArtiLinK Email Studio</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={onCancel} className="text-xs px-4 py-2 h-auto font-bold text-slate-500 hover:text-slate-900 hover:bg-slate-100">
                            <X size={14} className="mr-2" /> Annuler
                        </Button>
                        <Button size="sm" onClick={handleSave} className="text-xs px-5 py-2 h-auto font-bold uppercase tracking-widest bg-primary-600 hover:bg-primary-700 shadow-lg shadow-primary-500/20">
                            <Save size={14} className="mr-2" /> Enregistrer le modèle
                        </Button>
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 flex overflow-hidden">
                    {/* Left Settings Sidebar */}
                    <div className="w-80 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/50 dark:bg-slate-950/50 shrink-0 overflow-y-auto">
                        <div className="p-4 space-y-6">
                            {/* General Info */}
                            <div className="space-y-4">
                                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] px-1">Paramètres Généraux</h3>
                                <div className="space-y-3">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Nom du template</label>
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            placeholder="ex: Welcome Email"
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Sujet de l'email</label>
                                        <input
                                            type="text"
                                            value={subject}
                                            onChange={(e) => setSubject(e.target.value)}
                                            placeholder="ex: Bonjour {{firstName}} !"
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Brand Settings - CRITICAL FOR USER REQ */}
                            <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                                <h3 className="text-[10px] font-bold text-primary-600 uppercase tracking-[0.2em] px-1 flex items-center gap-2">
                                    <Palette size={12} /> Identité de votre marque
                                </h3>
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 ml-1 flex items-center gap-2">
                                            <Building2 size={12} className="text-slate-400" /> Nom de votre entreprise
                                        </label>
                                        <input
                                            type="text"
                                            value={companyName}
                                            onChange={(e) => setCompanyName(e.target.value)}
                                            placeholder="ex: Mon Entreprise"
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 ml-1 flex items-center gap-2">
                                            <Upload size={12} className="text-slate-400" /> URL du logo
                                        </label>
                                        <input
                                            type="text"
                                            value={logoUrl}
                                            onChange={(e) => setLogoUrl(e.target.value)}
                                            placeholder="https://votre-site.com/logo.png"
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 ml-1">Couleur primaire</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="color"
                                                value={primaryColor}
                                                onChange={(e) => setPrimaryColor(e.target.value)}
                                                className="w-10 h-10 rounded-lg border-0 cursor-pointer p-0 overflow-hidden"
                                            />
                                            <input
                                                type="text"
                                                value={primaryColor}
                                                onChange={(e) => setPrimaryColor(e.target.value)}
                                                className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm font-mono focus:ring-2 focus:ring-primary-500 outline-none transition-all uppercase"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Variables */}
                            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] px-1 mb-3">Variables Personnalisées</h3>
                                <div className="grid grid-cols-1 gap-1.5">
                                    {TEMPLATE_VARIABLES.map((v) => (
                                        <button
                                            key={v.key}
                                            onClick={() => insertVariable(v.key)}
                                            className="w-full px-3 py-2 text-left text-[11px] hover:bg-primary-50 dark:hover:bg-primary-900/20 group flex justify-between items-center transition-all rounded-lg border border-transparent hover:border-primary-100 dark:hover:border-primary-900/30 font-medium"
                                        >
                                            <span className="text-slate-600 dark:text-slate-400">{v.label}</span>
                                            <code className="text-[10px] text-primary-600 font-bold bg-primary-100/50 dark:bg-primary-900/30 px-1.5 py-0.5 rounded uppercase">{v.key}</code>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Editor Area */}
                    <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
                        {/* Tab Headers */}
                        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900">
                            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                                <button
                                    onClick={() => setEditMode('text')}
                                    className={`px-5 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 ${editMode === 'text'
                                        ? 'bg-white dark:bg-slate-900 text-primary-600 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                        }`}
                                >
                                    <Type size={14} /> Saisie Simple (ArtiLinK Transformation)
                                </button>
                                <button
                                    onClick={() => setEditMode('html')}
                                    className={`px-5 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 ${editMode === 'html'
                                        ? 'bg-white dark:bg-slate-900 text-primary-600 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                        }`}
                                >
                                    <Code size={14} /> Code HTML Expert
                                </button>
                            </div>
                            
                            <div className="flex items-center gap-3">
                                {editMode === 'text' && (
                                    <div className="flex items-center gap-2 px-3 py-1.5 bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 rounded-full border border-primary-100 dark:border-primary-900/30 text-[10px] font-bold uppercase tracking-widest animate-pulse">
                                        <Sparkles size={12} /> Live Transformation
                                    </div>
                                )}
                                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                                    <button onClick={() => setPreviewDevice('desktop')} className={`p-1.5 rounded-md ${previewDevice === 'desktop' ? 'bg-white dark:bg-slate-900 text-primary-600 shadow-sm' : 'text-slate-400'}`}>
                                        <Monitor size={14} />
                                    </button>
                                    <button onClick={() => setPreviewDevice('mobile')} className={`p-1.5 rounded-md ${previewDevice === 'mobile' ? 'bg-white dark:bg-slate-900 text-primary-600 shadow-sm' : 'text-slate-400'}`}>
                                        <Smartphone size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Editor View */}
                        <div className="flex-1 flex overflow-hidden">
                            {editMode === 'text' ? (
                                <div className="flex-1 flex">
                                    <div className="w-1/2 flex flex-col border-r border-slate-200 dark:border-slate-800 p-8 bg-white dark:bg-slate-900">
                                        <textarea
                                            ref={editorRef}
                                            value={textContent}
                                            onChange={(e) => setTextContent(e.target.value)}
                                            className="flex-1 w-full bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 font-sans text-base resize-none outline-none leading-relaxed p-8 rounded-2xl border border-slate-200 dark:border-slate-800 focus:ring-4 focus:ring-primary-500/10 focus:border-primary-500 transition-all font-medium"
                                            spellCheck={true}
                                            placeholder="Rédigez ici le contenu de votre mail pour votre client..."
                                        />
                                    </div>
                                    <div className="w-1/2 bg-slate-50 dark:bg-slate-950 p-8 flex flex-col items-center overflow-y-auto">
                                        <div 
                                            className={`bg-white shadow-2xl transition-all h-fit ${previewDevice === 'mobile' ? 'w-[375px]' : 'w-full'}`}
                                            style={{ borderRadius: previewDevice === 'mobile' ? '40px' : '4px', overflow: 'hidden', border: previewDevice === 'mobile' ? '12px solid #1e293b' : '1px solid #e2e8f0' }}
                                        >
                                            <iframe
                                                srcDoc={getPreviewHtml()}
                                                className="w-full border-0"
                                                style={{ minHeight: '600px', height: '100%' }}
                                                title="ArtiLinK Preview"
                                            />
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex-1 flex flex-col p-8">
                                    <textarea
                                        ref={editorRef}
                                        value={htmlContent}
                                        onChange={(e) => setHtmlContent(e.target.value)}
                                        className="flex-1 w-full p-10 bg-slate-950 text-sky-400 font-mono text-sm shadow-inner rounded-2xl outline-none resize-none border border-slate-800 leading-relaxed selection:bg-primary-500/30"
                                        spellCheck={false}
                                        placeholder="<!-- Code HTML personnalisé -->"
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};
