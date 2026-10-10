import { useMutation } from '@tanstack/react-query';
import { apiService } from '../services/api';

export type SuggestionType = 'email_reply' | 'next_steps' | 'call_script';

export interface AIResponse {
    suggestion: string;
    model: string;
    duration: number;
}

export const useAI = () => {
    const summarizeMutation = useMutation({
        mutationFn: (text: string) => apiService.aiSummarize(text),
    });

    const sentimentMutation = useMutation({
        mutationFn: (text: string) => apiService.aiSentiment(text),
    });

    const suggestMutation = useMutation({
        mutationFn: ({ context, type }: { context: string; type: SuggestionType }) =>
            apiService.aiSuggest(context, type),
    });

    return {
        // Summarize
        summarize: summarizeMutation.mutateAsync,
        summarizing: summarizeMutation.isPending,
        summaryResult: summarizeMutation.data?.summary,

        // Sentiment
        analyzeSentiment: sentimentMutation.mutateAsync,
        analyzingSentiment: sentimentMutation.isPending,
        sentimentResult: sentimentMutation.data?.sentiment,

        // Suggest
        suggest: suggestMutation.mutateAsync,
        suggesting: suggestMutation.isPending,
        suggestionResult: suggestMutation.data,

        // Errors
        summarizeError: summarizeMutation.error,
        sentimentError: sentimentMutation.error,
        suggestError: suggestMutation.error,

        // Reset
        resetSummary: summarizeMutation.reset,
        resetSentiment: sentimentMutation.reset,
        resetSuggestion: suggestMutation.reset,
    };
};
