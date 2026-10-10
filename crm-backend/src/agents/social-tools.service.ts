// Outils social / outreach — RaApi service for DM drafting.

import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { RaToolsService } from './ra-tools.service';

@Injectable()
export class SocialToolsService {
  constructor(private readonly raTools: RaToolsService) {}

  /// Brouillon DM LinkedIn / X à partir du contexte lead.
  async draftOutreach(
    req: Request,
    params: {
      channel: 'linkedin' | 'twitter';
      contactName: string;
      contactRole: string;
      companyName: string;
      valueProp: string;
      extraContext?: string;
    },
  ): Promise<{ draft: string }> {
    const channelLabel = params.channel === 'linkedin' ? 'LinkedIn' : 'X/Twitter';
    const prompt = `Rédige un message de prospection B2B pour ${channelLabel}.
Destinataire : ${params.contactName} (${params.contactRole})
Entreprise : ${params.companyName}
Value prop : ${params.valueProp}
${params.extraContext ? `Contexte :\n${params.extraContext}` : ''}

Contraintes : français, ≤ 350 mots, une CTA, pas de placeholders [Votre Nom] — termine par une formule de politesse générique.`;

    const resp = await this.raTools.chat({
      messages: [
        { role: 'user', content: prompt },
      ],
      max_tokens: 800,
      temperature: 0.7,
    });
    return { draft: resp.answer.trim() };
  }
}
