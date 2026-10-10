// Wrapper compatibilité pour le wizard 5-steps de Register porté depuis
// devlinkscrm (Next.js). Bridge Supabase → better-auth authClient.

import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { authClient } from '@/services/auth';
import { toast } from 'react-hot-toast';
import { AUTH_ROUTES } from '@/config/auth_lp';

export interface OnboardingData {
    fullName: string;
    organizationName: string;
    industry: string;
    teamSize: string;
    email: string;
    password?: string;
}

export const initialOnboardingData: OnboardingData = {
    fullName: '',
    organizationName: '',
    industry: '',
    teamSize: '',
    email: '',
    password: '',
};

export function useOnboarding() {
    const navigate = useNavigate();
    const [currentStep, setCurrentStep] = useState(1);
    const [data, setData] = useState<OnboardingData>(initialOnboardingData);
    const [isLoading, setIsLoading] = useState(false);

    const updateData = useCallback((partial: Partial<OnboardingData>) => {
        setData((prev) => ({ ...prev, ...partial }));
    }, []);

    const nextStep = useCallback(() => {
        setCurrentStep((s) => s + 1);
    }, []);

    const prevStep = useCallback(() => {
        setCurrentStep((s) => Math.max(1, s - 1));
    }, []);

    const finishOnboarding = useCallback(async () => {
        setIsLoading(true);
        try {
            const { error } = await authClient.signUp.email({
                email: data.email,
                password: data.password || '',
                name: data.fullName,
                // HashRouter : la cible post-vérification email doit inclure le `#`,
                // sinon better-auth redirige sur `/dashboard` (URL inconnue côté
                // HashRouter qui n'a que des paths `#/...`).
                callbackURL: `/#${AUTH_ROUTES.DASHBOARD}`,
            });

            if (error) {
                if (error.message?.includes('SIGNUP_DISABLED')) {
                    toast.error("L'inscription publique est désactivée. Contactez votre administrateur pour obtenir une invitation.");
                } else {
                    toast.error(error.message || "Erreur lors de la création du compte");
                }
                return;
            }

            toast.success('Compte créé. Vérifiez votre email.');
            navigate(AUTH_ROUTES.SUCCESS);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Erreur inconnue';
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    }, [data, navigate]);

    return {
        currentStep,
        data,
        isLoading,
        updateData,
        nextStep,
        prevStep,
        finishOnboarding,
        setCurrentStep,
    };
}
