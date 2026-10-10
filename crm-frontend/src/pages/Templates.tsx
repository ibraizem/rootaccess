import React, { useState, useEffect } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Plus, Edit2, Trash2, Mail, FileText, Search, Type, Code } from 'lucide-react';
import { EmailTemplate } from '../services/api';
import { EmailTemplateEditor } from '../components/EmailTemplateEditor';
import api from '../services/api';
import { useToast } from '../components/ui/Toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { PageHeader } from '../components/PageHeader';

export const Templates: React.FC = () => {
    const [templates, setTemplates] = useState<EmailTemplate[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | undefined>(undefined);
    const { success, error } = useToast();

    // Fix TypeScript error: EmailTemplate has optional htmlContent but EmailTemplateEditor requires it
    const fixTemplateType = (template: EmailTemplate | undefined): { 
        name: string; 
        subject: string; 
        htmlContent: string; 
        textContent?: string;
        brandConfig?: { companyName?: string; logoUrl?: string; primaryColor?: string }
    } => {
        if (!template) {
            return { name: '', subject: '', htmlContent: getDefaultTemplate(), textContent: '' };
        }
        return {
            name: template.name,
            subject: template.subject,
            htmlContent: template.htmlContent || getDefaultTemplate(),
            textContent: template.textContent || '',
            brandConfig: template.brandConfig,
        };
    };

    function getDefaultTemplate(): string {
        return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background: #f4f4f5; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; }
    .header { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); padding: 32px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 24px; }
    .content { padding: 32px; color: #374151; line-height: 1.6; }
    .content h2 { color: #111827; margin-top: 0; }
    .button { display: inline-block; background: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; }
    .footer { background: #f9fafb; padding: 24px; text-align: center; font-size: 12px; color: #6b7280; }
    .footer a { color: #2563eb; text-decoration: none; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>DevLink</h1>
    </div>
    <div class="content">
      <h2>Bonjour {{contactName}},</h2>
      <p>Nous espérons que ce message vous trouve bien.</p>
      <p>Votre contenu ici...</p>
      <p style="text-align: center; margin: 32px 0;">
        <a href="#" class="button">En savoir plus</a>
      </p>
      <p>Cordialement,<br>L'équipe DevLink</p>
    </div>
    <div class="footer">
      <p>© 2026 DevLink. Tous droits réservés.</p>
      <p><a href="{{unsubscribeLink}}">Se désinscrire</a></p>
    </div>
  </div>
</body>
</html>`;
    };

    useEffect(() => {
        fetchTemplates();
    }, []);

    const fetchTemplates = async () => {
        setLoading(true);
        try {
            const data = await api.getEmailTemplates();
            setTemplates(data);
        } catch (err) {
            console.error("Failed to fetch templates", err);
            error("Impossible de charger les templates");
        } finally {
            setLoading(false);
        }
    };

    const handleCreateClick = () => {
        setEditingTemplate(undefined);
        setIsEditorOpen(true);
    };

    const handleEditClick = (template: EmailTemplate) => {
        setEditingTemplate(template);
        setIsEditorOpen(true);
    };

    const handleDeleteClick = async (id: string) => {
        if (window.confirm('Êtes-vous sûr de vouloir supprimer ce template ?')) {
            try {
                await api.deleteEmailTemplate(id);
                success('Template supprimé avec succès');
                fetchTemplates();
            } catch (err) {
                console.error("Failed to delete template", err);
                error("Erreur lors de la suppression");
            }
        }
    };

    const handleSaveTemplate = async (templateData: { 
        name: string; 
        subject: string; 
        htmlContent: string; 
        textContent?: string;
        brandConfig?: { companyName?: string; logoUrl?: string; primaryColor?: string }
    }) => {
        try {
            if (editingTemplate) {
                await api.updateEmailTemplate(editingTemplate.id, templateData);
                success('Template mis à jour avec succès');
            } else {
                await api.createEmailTemplate(templateData);
                success('Template créé avec succès');
            }
            setIsEditorOpen(false);
            fetchTemplates();
        } catch (err) {
            console.error("Failed to save template", err);
            error("Erreur lors de l'enregistrement");
        }
    };

    const filteredTemplates = templates.filter(t =>
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.subject.toLowerCase().includes(searchQuery.toLowerCase())
    );

if (isEditorOpen) {
    return (
        <EmailTemplateEditor
            template={fixTemplateType(editingTemplate)}
            onSave={handleSaveTemplate}
            onCancel={() => setIsEditorOpen(false)}
        />
    );
}

    return (
        <div className="animate-fadeIn min-h-full bg-slate-50 dark:bg-slate-950">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <Mail size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Templates Email
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                                Gérez vos modèles d'emails marketing
                            </p>
                        </div>
                    </div>
                }
                right={
                    <Button onClick={handleCreateClick} variant="primary" size="sm" className="font-bold text-[10px] uppercase flex items-center gap-1.5 transition-all">
                        <Plus size={12} /> Nouveau
                    </Button>
                }
            />

            <div className="max-w-7xl mx-auto px-4 py-2 space-y-4 mt-6 relative z-10">
                <Card noPadding>
                    {/* Toolbar */}
                    <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="relative max-w-sm">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={12} />
                            <input
                                type="text"
                                placeholder="Rechercher un template..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-7 pr-2 py-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-xs focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                        </div>
                    </div>

                    {/* Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 p-3">
                        {loading ? (
                            [...Array(4)].map((_, i) => (
                                <div key={i} className="h-32 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse"></div>
                            ))
                        ) : filteredTemplates.length > 0 ? (
                            filteredTemplates.map((template) => (
                                <div key={template.id} className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden hover:shadow-sm transition-all hover:border-primary-500/50">
                                    <div className="aspect-video bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 flex items-center justify-center relative overflow-hidden">
                                        {/* Simple preview or icon */}
                                        <div className="absolute inset-0 opacity-50 scale-[0.35] origin-top-left p-4 pointer-events-none select-none overflow-hidden" dangerouslySetInnerHTML={{ __html: template.htmlContent || '' }}></div>
                                        <div className="absolute inset-0 bg-gradient-to-t from-white/95 via-white/20 to-transparent dark:from-slate-900/95 flex items-end justify-center pb-3 opacity-0 group-hover:opacity-100 transition-all transform translate-y-2 group-hover:translate-y-0">
                                            <Button size="sm" onClick={() => handleEditClick(template)} className="text-[11px] px-3 py-1.5 h-auto font-bold shadow-lg">
                                                <Edit2 size={10} className="mr-1.5" /> Modifier
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="p-3">
                                        <div className="flex justify-between items-start mb-1.5">
                                            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate pr-2" title={template.name}>{template.name}</h3>
                                            <button
                                                onClick={() => handleDeleteClick(template.id)}
                                                className="text-slate-300 hover:text-red-500 transition-colors p-1 rounded-md hover:bg-red-50 dark:hover:bg-red-950/30"
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                        <p className="text-[11px] text-slate-500 truncate mb-3 font-medium">{template.subject}</p>
                                        <div className="flex justify-between items-center text-[10px]">
                                            <span className={`px-2 py-0.5 rounded-full font-bold uppercase tracking-wider flex items-center gap-1 ${template.textContent && !template.htmlContent?.includes('<body>') ? 'bg-amber-50 text-amber-600 border border-amber-100' : 'bg-primary-50 text-primary-600 border border-primary-100'}`}>
                                                {template.textContent && !template.htmlContent?.includes('<body>') ? <Type size={10} /> : <Code size={10} />}
                                                {template.textContent && !template.htmlContent?.includes('<body>') ? 'Texte' : 'HTML'}
                                            </span>
                                            <span className="font-semibold text-slate-400">{format(new Date(template.updatedAt), 'd MMM yy', { locale: fr })}</span>
                                        </div>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="col-span-full py-8 text-center text-slate-500 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 m-4">
                                <Mail size={24} className="mx-auto mb-2 text-slate-400" />
                                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Aucun template trouvé.</p>
                                <p className="text-xs text-slate-400 mt-0.5">Créez votre premier modèle d'email.</p>
                                <Button variant="outline" className="mt-3 text-xs" onClick={handleCreateClick} size="sm">Créer un template</Button>
                            </div>
                        )}
                    </div>
                </Card>
            </div>
        </div>
    );
};
