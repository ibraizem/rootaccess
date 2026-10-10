import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';

export interface AIResponse {
    content: string;
    model: string;
    duration: number;
}

@Injectable()
export class AiService {
    private readonly logger = new Logger(AiService.name);
    private readonly ollamaUrl: string;
    private readonly defaultModel: string;

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
    ) {
        this.ollamaUrl = this.configService.get<string>('OLLAMA_API_URL', 'http://localhost:11434');
        this.defaultModel = this.configService.get<string>('OLLAMA_MODEL', 'mistral');
    }

    async generateText(prompt: string, model?: string): Promise<AIResponse> {
        const selectedModel = model || this.defaultModel;
        try {
            const start = Date.now();
            const { data } = await firstValueFrom(
                this.httpService.post(`${this.ollamaUrl}/api/generate`, {
                    model: selectedModel,
                    prompt: prompt,
                    stream: false,
                }),
            );
            const duration = Date.now() - start;

            return {
                content: data.response,
                model: selectedModel,
                duration,
            };
        } catch (error) {
            this.logger.error(`Ollama generation failed: ${error.message}`, error.stack);
            throw error;
        }
    }

    async analyzeSentiment(text: string): Promise<string> {
        const prompt = `Analyze the sentiment of the following text and reply with ONLY one word: POSITIVE, NEGATIVE, or NEUTRAL.\n\nText: "${text}"`;
        const response = await this.generateText(prompt);
        return response.content.trim().toUpperCase();
    }

    async summarize(text: string): Promise<string> {
        const prompt = `Summarize the following text in a concise manner (max 3 sentences):\n\n"${text}"`;
        const response = await this.generateText(prompt);
        return response.content.trim();
    }

    async searchIntent(query: string): Promise<{ intent: 'SEARCH' | 'ACTION' | 'RAG'; confidence: number }> {
        const prompt = `Classify this search query into one of these categories:
        - SEARCH: Simple search for name, company, email or title.
        - ACTION: Request to perform an operation (create, update, delete).
        - RAG: Question about statistics, trends, or complex information.

        Reply only in JSON format: {"intent": "CATEGORY", "confidence": 0.9}

        Query: "${query}"`;

        try {
            const response = await this.generateText(prompt, 'granite:latest');
            const content = response.content;

            // Robust JSON extraction SOTA
            const startBracket = content.indexOf('{');
            const endBracket = content.lastIndexOf('}');

            if (startBracket === -1 || endBracket === -1) {
                throw new Error("No JSON object found in LLM response");
            }

            const jsonStr = content.substring(startBracket, endBracket + 1);
            const parsed = JSON.parse(jsonStr);

            return {
                intent: (['SEARCH', 'ACTION', 'RAG'].includes(parsed.intent) ? parsed.intent : 'SEARCH') as any,
                confidence: parsed.confidence || 0.5
            };
        } catch (error) {
            this.logger.warn(`Intent detection failed for query "${query}", defaulting to SEARCH. Reason: ${error.message}`);
            return { intent: 'SEARCH', confidence: 1.0 };
        }
    }

    async ragAnswer(query: string, context: string): Promise<string> {
        const prompt = `Tu es DevLink Assistant, un expert en gestion de CRM.
        Utilise les données fournies ci-dessous pour répondre à la question de l'utilisateur de manière concise et professionnelle.
        Si la réponse n'est pas dans les données, admets-le poliment.

        DONNÉES :
        ${context}

        QUESTION : ${query}
        RÉPONSE (en français) :`;

        const response = await this.generateText(prompt, 'hf.co/PleIAs/Pleias-RAG-350M-gguf:latest');
        return response.content.trim();
    }

    async serpApiSearch(query: string): Promise<any[]> {
        const apiKey = this.configService.get<string>('SERPAPI_API_KEY', '9d9ce6d6be5b6e152659d16f6deb13a9fd162569f11b1b6ed75bd4eb9f9e3084');
        try {
            this.logger.log(`Calling SerpAPI for query: ${query}`);
            const { data } = await firstValueFrom(
                this.httpService.get('https://serpapi.com/search.json', {
                    params: {
                        q: query,
                        api_key: apiKey,
                        engine: 'google',
                        hl: 'fr',
                        gl: 'fr',
                        num: 3
                    }
                })
            );
            this.logger.log(`SerpAPI response received. Organic results count: ${data.organic_results?.length || 0}`);
            return data.organic_results || [];
        } catch (error: any) {
            this.logger.error(`SerpAPI search failed: ${error.message}`);
            if (error.response?.data) {
                this.logger.error(`SerpAPI Error Data: ${JSON.stringify(error.response.data)}`);
            }
            return [];
        }
    }

    async semanticRank(query: string, results: any[]): Promise<any[]> {
        // Here we could use embeddings (jina) to re-rank results
        // For now, we simulate or use a simpler prompt-based reranking if feasible
        // But to keep it performant, we'll just return results for now or do a simple client-side logic
        return results;
    }
}
