import { Controller, Post, Body, Logger, UseGuards, Req } from '@nestjs/common';
import { AiService } from './ai.service';
import { LeadsService } from '../leads/leads.service';
import { TasksService } from '../tasks/tasks.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { AuthGuard } from '../auth/auth.guard';

// DTOs
class SummarizeDto {
    text: string;
}

class SentimentDto {
    text: string;
}

class SuggestDto {
    context: string;
    type: 'email_reply' | 'next_steps' | 'call_script';
}

class SearchDto {
    query: string;
}

export class EnrichDto {
    leadId: string;
}

@Controller('ai')
@UseGuards(AuthGuard)
export class AiController {
    private readonly logger = new Logger(AiController.name);

    constructor(
        private readonly aiService: AiService,
        private readonly leadsService: LeadsService,
        private readonly tasksService: TasksService,
        private readonly campaignsService: CampaignsService,
    ) { }

    @Post('summarize')
    async summarize(@Body() dto: SummarizeDto) {
        this.logger.log('Summarize request received');
        const summary = await this.aiService.summarize(dto.text);
        return { summary };
    }

    @Post('sentiment')
    async sentiment(@Body() dto: SentimentDto) {
        this.logger.log('Sentiment analysis request received');
        const sentiment = await this.aiService.analyzeSentiment(dto.text);
        return { sentiment };
    }

    @Post('suggest')
    async suggest(@Body() dto: SuggestDto) {
        this.logger.log(`Suggestion request received for type: ${dto.type}`);

        let prompt: string;
        switch (dto.type) {
            case 'email_reply':
                prompt = `Tu es un assistant commercial expert. Génère une réponse email professionnelle et concise basée sur ce contexte:\n\n${dto.context}\n\nRéponse suggérée:`;
                break;
            case 'next_steps':
                prompt = `Tu es un assistant commercial expert. Analyse ce contexte et suggère les 3 prochaines actions à effectuer pour avancer ce dossier:\n\n${dto.context}\n\nProchaines étapes:`;
                break;
            case 'call_script':
                prompt = `Tu es un assistant commercial expert. Génère un script d'appel téléphonique court et efficace basé sur ce contexte:\n\n${dto.context}\n\nScript d'appel:`;
                break;
            default:
                prompt = `Génère une suggestion utile basée sur ce contexte:\n\n${dto.context}`;
        }

        const response = await this.aiService.generateText(prompt);
        return {
            suggestion: response.content,
            model: response.model,
            duration: response.duration
        };
    }

    @Post('search')
    async smartSearch(@Body() dto: SearchDto, @Req() req: any) {
        const user = req.user;
        const workspaceId = (req.headers['x-workspace-id'] as string) || user.workspaceId;
        const finalWorkspaceId = (workspaceId === 'all' || user.role === 'SUPER_ADMIN' && !workspaceId) ? undefined : workspaceId;

        this.logger.log(`[Search] Query: "${dto.query}" | Workspace: ${finalWorkspaceId || 'ALL'} | Role: ${user.role}`);

        // 1. Fetch real data from primary services (standard SQL search)
        const [leadsRes, tasks, campaigns] = await Promise.all([
            this.leadsService.getAllLeads(undefined, 1, 20, undefined, undefined, undefined, undefined, dto.query, undefined, finalWorkspaceId, true, user.role),
            this.tasksService.findAll(user.id, { search: dto.query, workspaceId: finalWorkspaceId, userRole: user.role } as any),
            this.campaignsService.getAllCampaigns(false, undefined, finalWorkspaceId, dto.query, user.role),
        ]);

        this.logger.log(`[Search] Found: ${leadsRes.data.length} leads, ${tasks.length} tasks, ${campaigns.length} campaigns`);

        return {
            intent: 'SEARCH',
            aiResponse: null,
            results: {
                leads: leadsRes.data,
                tasks: tasks.slice(0, 8),
                campaigns: campaigns.slice(0, 8),
                web: []
            }
        };
    }

    @Post('enrich')
    async enrichLead(@Body() dto: EnrichDto) {
        this.logger.log(`Enrichment request received for lead: ${dto.leadId}`);
        const lead = await this.leadsService.getLeadById(dto.leadId);
        if (!lead) {
            throw new Error("Lead not found");
        }

        const company = lead.company || lead.contactName;
        const searchQuery = `${company} siret adresse téléphone email dirigeant chiffre d'affaires`;

        // 1. SerpAPI Search
        const webResults = await this.aiService.serpApiSearch(searchQuery);
        const context = webResults.map(w => `TITRE: ${w.title}\nEXTRAIT: ${w.snippet}`).join('\n\n');

        // 2. Extract data using LLM
        const prompt = `Voici des résultats de recherche web concernant l'entreprise "${company}".
        Extrait les informations suivantes et renvoie UNIQUEMENT un objet JSON valide avec ces clés exactes (mets null si l'information est introuvable) :
        "siret", "telephone", "email", "siteWeb", "dirigeant", "chiffreAffaires", "adresse", "description"

        RESULTATS WEB:
        ${context}
        
        RÉPONSE JSON UNIQUEMENT :`;

        const response = await this.aiService.generateText(prompt, 'granite:latest');

        let extractedData = {
            siret: null, telephone: null, email: null, siteWeb: null,
            dirigeant: null, chiffreAffaires: null, adresse: null, description: null
        };

        try {
            const content = response.content;
            const startBracket = content.indexOf('{');
            const endBracket = content.lastIndexOf('}');
            if (startBracket !== -1 && endBracket !== -1) {
                const jsonStr = content.substring(startBracket, endBracket + 1);
                extractedData = { ...extractedData, ...JSON.parse(jsonStr) };
            }
        } catch (e) {
            this.logger.warn("Failed to parse LLM JSON for enrichment", e.message);
        }

        return {
            leadId: dto.leadId,
            data: extractedData,
            sources: webResults
        };
    }
}
