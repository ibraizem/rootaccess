# Allax Artisans — Landing publique — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livrer la landing publique Allax Artisans dans `crm-frontend` (route `/product/artisans`, design system Allax, i18n FR/EN, 8 sections) + un intake de contact réel (`POST /buyer/contact` → table `ContactRequest`).

**Architecture:** Page composée de sections isolées sous `src/components/artisans/`, stylée avec les tokens Allax (`--ax-*`, Plus Jakarta Sans, light, émeraude/magenta). Toutes les chaînes en i18n (`artisans` namespace, fr.ts + en.ts), via `useTranslation`. Le CTA poste vers un endpoint public NestJS qui persiste un `ContactRequest`.

**Tech Stack:** React 19 + Vite + react-i18next + HashRouter (crm-frontend) ; NestJS + Prisma + vitest (crm-backend). Tokens : `crm-frontend/src/styles/allax-tokens.css`.

**Notes d'environnement :**
- **Pas de git** dans ce repo → les étapes « Commit » sont des checkpoints (ne pas exécuter `git`).
- **Pas de build** : jamais `vite build` / `nest build` / serveur en continu. `npx vitest run` et `npx tsc --noEmit` OK. La vérif visuelle (dev server) est à la main du user.
- **Migrations** : `prisma migrate dev` FONCTIONNE de nouveau (historique baseliné `00000000000000_baseline`). L'utiliser normalement.
- **Design system** : tokens Allax `--ax-*` UNIQUEMENT. Pas de Fraunces/Geist/JetBrains (= RootAccess). Pas de section dark isolée (footer dark OK). Plus Jakarta Sans déjà chargée via `index.html`.
- **i18n** : toute chaîne via `useTranslation()` + clés ajoutées dans `fr.ts` ET `en.ts`. Aucun texte hardcodé.

---

## File Structure

**Backend (`crm-backend`)**
- `prisma/schema.prisma` — modèle `ContactRequest`.
- `src/buyer/dto/contact.dto.ts` — `ContactDto`.
- `src/buyer/buyer-contact.service.ts` (+ `.spec.ts`) — persiste un `ContactRequest`.
- `src/buyer/buyer-contact.controller.ts` — `POST /buyer/contact` (public).
- `src/buyer/buyer.module.ts` — enregistre service + controller.

**Frontend (`crm-frontend`)**
- `src/i18n/locales/fr.ts` + `en.ts` — namespace `artisans`.
- `src/services/artisans-api.ts` — `contact(payload)`.
- `src/components/artisans/{ArtisansNavbar,ArtisansHero,ArtisansProof,ArtisansOffers,ArtisansSegments,ArtisansHowItWorks,ArtisansContact,ArtisansFooter}.tsx`
- `src/pages/ArtisansLanding.tsx` — compose les sections.
- `src/App.tsx` — route `/product/artisans`.

---

## Task 1: Modèle `ContactRequest` + endpoint public

**Files:**
- Modify: `crm-backend/prisma/schema.prisma`
- Create: `crm-backend/src/buyer/dto/contact.dto.ts`
- Create: `crm-backend/src/buyer/buyer-contact.service.ts`
- Test: `crm-backend/src/buyer/buyer-contact.service.spec.ts`
- Create: `crm-backend/src/buyer/buyer-contact.controller.ts`
- Modify: `crm-backend/src/buyer/buyer.module.ts`

- [ ] **Step 1: Ajouter le modèle Prisma**

Dans `crm-backend/prisma/schema.prisma`, ajouter (zone des models) :

```prisma
model ContactRequest {
  id        String   @id @default(cuid())
  name      String
  company   String
  email     String
  segment   String?
  message   String?
  source    String   @default("allax-artisans")
  createdAt DateTime @default(now())

  @@index([createdAt])
}
```

- [ ] **Step 2: Migration**

Run: `cd crm-backend && npx prisma migrate dev --name add_contact_request`
Expected: migration créée et appliquée, `prisma generate` ré-exécuté. (`migrate dev` fonctionne depuis le baseline.)

- [ ] **Step 3: Vérifier le client Prisma**

Run: `cd crm-backend && node -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.contactRequest.count().then(c=>{console.log('ContactRequest',c);return p.\$disconnect()})"`
Expected: `ContactRequest 0`.

- [ ] **Step 4: DTO**

Create `crm-backend/src/buyer/dto/contact.dto.ts` :

```ts
export class ContactDto {
  name: string;
  company: string;
  email: string;
  segment?: string;
  message?: string;
}
```

- [ ] **Step 5: Test du service (échoue)**

Create `crm-backend/src/buyer/buyer-contact.service.spec.ts` :

```ts
import { describe, it, expect, vi } from 'vitest';
import { BuyerContactService } from './buyer-contact.service';

describe('BuyerContactService.submit', () => {
  it('crée un ContactRequest avec source allax-artisans', async () => {
    const prisma = { contactRequest: { create: vi.fn().mockResolvedValue({ id: 'c1' }) } } as any;
    const svc = new BuyerContactService(prisma);
    const r = await svc.submit({ name: 'Jean', company: 'ACME', email: 'j@acme.fr', segment: 'assureur', message: 'hello' });
    expect(r).toEqual({ ok: true });
    expect(prisma.contactRequest.create).toHaveBeenCalledWith({
      data: { name: 'Jean', company: 'ACME', email: 'j@acme.fr', segment: 'assureur', message: 'hello', source: 'allax-artisans' },
    });
  });

  it('rejette si email/name/company manquant', async () => {
    const prisma = { contactRequest: { create: vi.fn() } } as any;
    const svc = new BuyerContactService(prisma);
    await expect(svc.submit({ name: '', company: 'ACME', email: 'j@acme.fr' } as any)).rejects.toThrow();
    expect(prisma.contactRequest.create).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 6: Run → FAIL**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-contact.service.spec.ts`
Expected: FAIL (`BuyerContactService` introuvable).

- [ ] **Step 7: Implémenter le service**

Create `crm-backend/src/buyer/buyer-contact.service.ts` :

```ts
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ContactDto } from './dto/contact.dto';

@Injectable()
export class BuyerContactService {
  constructor(private prisma: PrismaService) {}

  async submit(dto: ContactDto): Promise<{ ok: true }> {
    if (!dto.name || !dto.company || !dto.email) {
      throw new BadRequestException('name, company et email requis');
    }
    await this.prisma.contactRequest.create({
      data: {
        name: dto.name,
        company: dto.company,
        email: dto.email,
        segment: dto.segment ?? null,
        message: dto.message ?? null,
        source: 'allax-artisans',
      },
    });
    return { ok: true };
  }
}
```

- [ ] **Step 8: Run → PASS**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-contact.service.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 9: Controller public**

Create `crm-backend/src/buyer/buyer-contact.controller.ts` :

```ts
import { Controller, Post, Body } from '@nestjs/common';
import { BuyerContactService } from './buyer-contact.service';
import { ContactDto } from './dto/contact.dto';

@Controller('buyer/contact')
export class BuyerContactController {
  constructor(private readonly contact: BuyerContactService) {}

  @Post()
  async submit(@Body() dto: ContactDto) {
    return this.contact.submit(dto);
  }
}
```

(Pas de `@UseGuards` — endpoint public.)

- [ ] **Step 10: Enregistrer dans le module**

Dans `crm-backend/src/buyer/buyer.module.ts` : ajouter `BuyerContactService` aux `providers`, `BuyerContactController` aux `controllers` (imports en haut).

- [ ] **Step 11: Vérifier**

Run: `cd crm-backend && npx vitest run src/buyer && npx tsc --noEmit -p tsconfig.json 2>&1 | grep -iE "buyer-contact|buyer.module" | head`
Expected: tous les tests buyer verts (dont les 2 nouveaux) ; pas d'erreur de type sur les fichiers contact.

- [ ] **Step 12: Checkpoint** (`feat(buyer): public contact intake for allax-artisans landing`)

---

## Task 2: i18n — namespace `artisans` (FR + EN)

**Files:**
- Modify: `crm-frontend/src/i18n/locales/fr.ts`
- Modify: `crm-frontend/src/i18n/locales/en.ts`

- [ ] **Step 1: Ajouter le namespace `artisans` dans `fr.ts`**

Dans `crm-frontend/src/i18n/locales/fr.ts`, juste avant la dernière ligne `} as const;`, ajouter la clé `artisans` (terminer par une virgule après le bloc précédent) :

```ts
  artisans: {
    nav: { offers: 'Offres', who: 'Pour qui', contact: 'Contact', cta: 'Demander un accès' },
    hero: {
      badge: 'Réseau vérifié · opéré depuis 2013',
      title: 'Le réseau d\'artisans certifiés, assurés et vérifiés.',
      sub: 'Des artisans du dépannage et de la rénovation, par zone et par métier. Coordonnées activables, vérification garantie.',
      ctaPrimary: 'Demander un accès',
      ctaSecondary: 'Voir les offres',
      stat1Value: '+8 000', stat1Label: 'artisans au réseau',
      stat2Value: '~20', stat2Label: 'métiers couverts',
      stat3Value: '2013', stat3Label: 'réseau opéré depuis',
      checks: 'Kbis · CIN + selfie · diplômes · RC Pro · décennale · qualifications · label · URSSAF',
    },
    proof: {
      title: 'La vérification, c\'est notre métier.',
      body: 'Chaque artisan passe un contrôle documentaire complet. La preuve reste chez nous, mobilisable en cas de litige — nous ne cédons jamais les documents. Ce que vous obtenez : des coordonnées d\'artisans que nous garantissons vérifiés.',
      points: 'Identité, assurances et qualifications contrôlées · échéances suivies · réseau tenu à jour',
    },
    offers: {
      title: 'Trois façons d\'activer le réseau',
      priceNote: 'Sur devis',
      lotTitle: 'Accès par lot',
      lotDesc: 'Une sélection one-shot par zone et par métier (ex. 50 plombiers en Île-de-France).',
      subTitle: 'Abonnement',
      subDesc: 'Accès récurrent à la base vivante, segmentée par région et métier, tenue à jour.',
      verifTitle: 'Vérification à la demande',
      verifDesc: 'Envoyez votre liste d\'artisans, recevez un rapport de vérification par artisan.',
      cta: 'Demander un accès',
    },
    who: {
      title: 'Pour qui',
      energyTitle: 'Franchiseurs énergie',
      energyDesc: 'Installateurs RGE assurés décennale, par zone, pour vos dossiers CEE.',
      insurerTitle: 'Assureurs BTP',
      insurerDesc: 'Un vivier d\'artisans dont les assurances sont contrôlées et suivies.',
      realestateTitle: 'Immobilier & syndics',
      realestateDesc: 'Des intervenants vérifiés pour vos interventions et travaux.',
      platformTitle: 'Plateformes',
      platformDesc: 'Sourcez plus d\'artisans vérifiés, par métier et par territoire.',
    },
    how: {
      title: 'Comment ça marche',
      step1Title: 'Vous définissez',
      step1Desc: 'Zone et métier ciblés.',
      step2Title: 'On fournit',
      step2Desc: 'Les coordonnées d\'artisans vérifiés correspondants.',
      step3Title: 'Vous activez',
      step3Desc: 'Par lot, par abonnement, ou en vérification à la demande.',
    },
    contact: {
      title: 'Demander un accès',
      sub: 'Décrivez votre besoin, nous revenons vers vous rapidement.',
      name: 'Nom', company: 'Société', email: 'Email',
      segment: 'Vous êtes', message: 'Votre besoin',
      segmentOptions: { energy: 'Franchiseur énergie', insurer: 'Assureur BTP', realestate: 'Immobilier / syndic', platform: 'Plateforme', other: 'Autre' },
      submit: 'Envoyer la demande',
      sending: 'Envoi…',
      success: 'Demande envoyée. Nous vous recontactons rapidement.',
      error: 'Échec de l\'envoi. Réessayez ou écrivez-nous directement.',
    },
    footer: { tagline: 'Le réseau d\'artisans vérifiés.', rights: 'Tous droits réservés.' },
  },
```

- [ ] **Step 2: Ajouter le MÊME namespace `artisans` dans `en.ts`** (mêmes clés, valeurs anglaises)

Dans `crm-frontend/src/i18n/locales/en.ts`, juste avant la dernière ligne de fermeture de l'objet, ajouter :

```ts
  artisans: {
    nav: { offers: 'Offers', who: 'Who it\'s for', contact: 'Contact', cta: 'Request access' },
    hero: {
      badge: 'Verified network · operating since 2013',
      title: 'The network of certified, insured and verified tradespeople.',
      sub: 'Home-repair and renovation tradespeople, by area and by trade. Activatable contact details, guaranteed verification.',
      ctaPrimary: 'Request access',
      ctaSecondary: 'See the offers',
      stat1Value: '8,000+', stat1Label: 'tradespeople in the network',
      stat2Value: '~20', stat2Label: 'trades covered',
      stat3Value: '2013', stat3Label: 'network operating since',
      checks: 'Kbis · ID + selfie · diplomas · liability ins. · 10-year warranty · qualifications · label · social security',
    },
    proof: {
      title: 'Verification is our craft.',
      body: 'Every tradesperson goes through a full document check. The proof stays with us, available in case of dispute — we never hand over the documents. What you get: contact details of tradespeople we guarantee as verified.',
      points: 'Identity, insurance and qualifications checked · expiry tracked · network kept up to date',
    },
    offers: {
      title: 'Three ways to activate the network',
      priceNote: 'On quote',
      lotTitle: 'Batch access',
      lotDesc: 'A one-shot selection by area and trade (e.g. 50 plumbers in Greater Paris).',
      subTitle: 'Subscription',
      subDesc: 'Recurring access to the living database, segmented by region and trade, kept up to date.',
      verifTitle: 'On-demand verification',
      verifDesc: 'Send us your list of tradespeople, get a verification report per tradesperson.',
      cta: 'Request access',
    },
    who: {
      title: 'Who it\'s for',
      energyTitle: 'Energy franchisors',
      energyDesc: 'RGE installers insured with 10-year warranty, by area, for your energy-saving files.',
      insurerTitle: 'Construction insurers',
      insurerDesc: 'A pool of tradespeople whose insurance is checked and tracked.',
      realestateTitle: 'Real estate & property managers',
      realestateDesc: 'Verified professionals for your interventions and works.',
      platformTitle: 'Platforms',
      platformDesc: 'Source more verified tradespeople, by trade and territory.',
    },
    how: {
      title: 'How it works',
      step1Title: 'You define',
      step1Desc: 'Target area and trade.',
      step2Title: 'We provide',
      step2Desc: 'The contact details of matching verified tradespeople.',
      step3Title: 'You activate',
      step3Desc: 'By batch, by subscription, or on-demand verification.',
    },
    contact: {
      title: 'Request access',
      sub: 'Describe your need, we\'ll get back to you quickly.',
      name: 'Name', company: 'Company', email: 'Email',
      segment: 'You are', message: 'Your need',
      segmentOptions: { energy: 'Energy franchisor', insurer: 'Construction insurer', realestate: 'Real estate / property manager', platform: 'Platform', other: 'Other' },
      submit: 'Send request',
      sending: 'Sending…',
      success: 'Request sent. We\'ll get back to you shortly.',
      error: 'Sending failed. Try again or email us directly.',
    },
    footer: { tagline: 'The verified tradespeople network.', rights: 'All rights reserved.' },
  },
```

- [ ] **Step 3: Vérifier la compilation TS des locales**

Run: `cd crm-frontend && npx tsc --noEmit 2>&1 | grep -iE "locales/(fr|en)" | head`
Expected: aucune sortie (les deux objets restent valides ; structure `artisans` identique des deux côtés).

- [ ] **Step 4: Checkpoint** (`feat(i18n): artisans namespace FR+EN`)

---

## Task 3: Client API front + section Contact

**Files:**
- Create: `crm-frontend/src/services/artisans-api.ts`
- Create: `crm-frontend/src/components/artisans/ArtisansContact.tsx`

- [ ] **Step 1: Client API**

Create `crm-frontend/src/services/artisans-api.ts` :

```ts
// Base alignée sur la convention crm-frontend (cf. src/services/api.ts) :
// le backend NestJS est servi sous le préfixe global /api, port 3001 en dev.
const API_BASE_URL =
  (import.meta as any).env?.VITE_API_URL || 'http://localhost:3001/api';

export interface ContactPayload {
  name: string;
  company: string;
  email: string;
  segment?: string;
  message?: string;
}

export const artisansApi = {
  async contact(payload: ContactPayload): Promise<{ ok: true }> {
    const res = await fetch(`${API_BASE_URL}/buyer/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const msg = (await res.json().catch(() => ({}))).message || res.statusText;
      throw new Error(Array.isArray(msg) ? msg.join(', ') : msg);
    }
    return res.json();
  },
};
```

- [ ] **Step 2: Section Contact**

Create `crm-frontend/src/components/artisans/ArtisansContact.tsx` :

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { artisansApi } from '../../services/artisans-api';

export function ArtisansContact() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: '', company: '', email: '', segment: 'energy', message: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    try {
      await artisansApi.contact(form);
      setStatus('success');
    } catch {
      setStatus('error');
    }
  }

  const segs = ['energy', 'insurer', 'realestate', 'platform', 'other'];

  return (
    <section id="contact" style={{ background: 'var(--ax-bg-soft)', padding: '5rem 1.5rem' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h2 style={{ fontSize: 'var(--ax-ts-h2)', color: 'var(--ax-ink)' }}>{t('artisans.contact.title')}</h2>
        <p style={{ color: 'var(--ax-muted)', marginBottom: '2rem' }}>{t('artisans.contact.sub')}</p>
        {status === 'success' ? (
          <p style={{ color: 'var(--ax-lead)', fontWeight: 600 }}>{t('artisans.contact.success')}</p>
        ) : (
          <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
            <input required placeholder={t('artisans.contact.name')} value={form.name} onChange={(e) => set('name', e.target.value)} />
            <input required placeholder={t('artisans.contact.company')} value={form.company} onChange={(e) => set('company', e.target.value)} />
            <input required type="email" placeholder={t('artisans.contact.email')} value={form.email} onChange={(e) => set('email', e.target.value)} />
            <select value={form.segment} onChange={(e) => set('segment', e.target.value)} aria-label={t('artisans.contact.segment')}>
              {segs.map((s) => <option key={s} value={s}>{t(`artisans.contact.segmentOptions.${s}`)}</option>)}
            </select>
            <textarea placeholder={t('artisans.contact.message')} value={form.message} onChange={(e) => set('message', e.target.value)} rows={4} />
            <button type="submit" disabled={status === 'sending'}
              style={{ background: 'var(--ax-lead)', color: '#fff', padding: '0.85rem 1.5rem', borderRadius: 10, border: 'none', fontWeight: 600, cursor: 'pointer' }}>
              {status === 'sending' ? t('artisans.contact.sending') : t('artisans.contact.submit')}
            </button>
            {status === 'error' && <p style={{ color: 'var(--ax-error)' }}>{t('artisans.contact.error')}</p>}
          </form>
        )}
      </div>
    </section>
  );
}
```

- [ ] **Step 3: Vérifier TS**

Run: `cd crm-frontend && npx tsc --noEmit 2>&1 | grep -iE "artisans-api|ArtisansContact" | head`
Expected: aucune sortie.

- [ ] **Step 4: Checkpoint** (`feat(artisans): contact section + api client`)

---

## Task 4: Sections Hero, Proof, Offers, Segments, HowItWorks, Navbar, Footer

**Files:**
- Create: `crm-frontend/src/components/artisans/ArtisansNavbar.tsx`
- Create: `crm-frontend/src/components/artisans/ArtisansHero.tsx`
- Create: `crm-frontend/src/components/artisans/ArtisansProof.tsx`
- Create: `crm-frontend/src/components/artisans/ArtisansOffers.tsx`
- Create: `crm-frontend/src/components/artisans/ArtisansSegments.tsx`
- Create: `crm-frontend/src/components/artisans/ArtisansHowItWorks.tsx`
- Create: `crm-frontend/src/components/artisans/ArtisansFooter.tsx`

Toutes les sections : `useTranslation`, tokens `--ax-*`, fond light (jamais d'inversion dark sauf footer), aucune chaîne hardcodée.

- [ ] **Step 1: Navbar**

Create `crm-frontend/src/components/artisans/ArtisansNavbar.tsx` :

```tsx
import { useTranslation } from 'react-i18next';

export function ArtisansNavbar() {
  const { t, i18n } = useTranslation();
  const toggle = () => i18n.changeLanguage(i18n.language === 'fr' ? 'en' : 'fr');
  return (
    <nav style={{ position: 'sticky', top: 0, zIndex: 20, background: 'var(--ax-bg)', borderBottom: '1px solid var(--ax-border)', padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <span style={{ fontWeight: 800, color: 'var(--ax-ink)' }}>Allax <span style={{ color: 'var(--ax-lead)' }}>Artisans</span></span>
      <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
        <a href="#offres" style={{ color: 'var(--ax-ink-2)', textDecoration: 'none' }}>{t('artisans.nav.offers')}</a>
        <a href="#who" style={{ color: 'var(--ax-ink-2)', textDecoration: 'none' }}>{t('artisans.nav.who')}</a>
        <button onClick={toggle} style={{ background: 'none', border: '1px solid var(--ax-border-strong)', borderRadius: 8, padding: '0.3rem 0.6rem', cursor: 'pointer', color: 'var(--ax-ink-2)' }}>{i18n.language === 'fr' ? 'EN' : 'FR'}</button>
        <a href="#contact" style={{ background: 'var(--ax-lead)', color: '#fff', padding: '0.5rem 1rem', borderRadius: 10, textDecoration: 'none', fontWeight: 600 }}>{t('artisans.nav.cta')}</a>
      </div>
    </nav>
  );
}
```

- [ ] **Step 2: Hero**

Create `crm-frontend/src/components/artisans/ArtisansHero.tsx` :

```tsx
import { useTranslation } from 'react-i18next';

export function ArtisansHero() {
  const { t } = useTranslation();
  const stats = [
    { v: t('artisans.hero.stat1Value'), l: t('artisans.hero.stat1Label') },
    { v: t('artisans.hero.stat2Value'), l: t('artisans.hero.stat2Label') },
    { v: t('artisans.hero.stat3Value'), l: t('artisans.hero.stat3Label') },
  ];
  return (
    <header style={{ background: 'var(--ax-bg)', padding: '5.5rem 1.5rem 4rem', textAlign: 'center' }}>
      <div style={{ maxWidth: 880, margin: '0 auto' }}>
        <span style={{ display: 'inline-block', background: 'var(--ax-lead-soft)', color: 'var(--ax-lead)', padding: '0.35rem 0.9rem', borderRadius: 999, fontSize: '0.85rem', fontWeight: 600, marginBottom: '1.5rem' }}>{t('artisans.hero.badge')}</span>
        <h1 style={{ fontSize: 'var(--ax-ts-display)', lineHeight: 1.05, color: 'var(--ax-ink)', margin: 0 }}>{t('artisans.hero.title')}</h1>
        <p style={{ fontSize: 'var(--ax-ts-lead)', color: 'var(--ax-muted)', maxWidth: 620, margin: '1.5rem auto 2rem' }}>{t('artisans.hero.sub')}</p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <a href="#contact" style={{ background: 'var(--ax-lead)', color: '#fff', padding: '0.9rem 1.8rem', borderRadius: 12, textDecoration: 'none', fontWeight: 600 }}>{t('artisans.hero.ctaPrimary')}</a>
          <a href="#offres" style={{ border: '1px solid var(--ax-border-strong)', color: 'var(--ax-ink)', padding: '0.9rem 1.8rem', borderRadius: 12, textDecoration: 'none', fontWeight: 600 }}>{t('artisans.hero.ctaSecondary')}</a>
        </div>
        <div style={{ display: 'flex', gap: '2.5rem', justifyContent: 'center', flexWrap: 'wrap', margin: '3rem 0 1.5rem' }}>
          {stats.map((s, i) => (
            <div key={i}>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--ax-ink)' }}>{s.v}</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--ax-muted)' }}>{s.l}</div>
            </div>
          ))}
        </div>
        <p style={{ fontSize: '0.8rem', color: 'var(--ax-muted-2)' }}>{t('artisans.hero.checks')}</p>
      </div>
    </header>
  );
}
```

- [ ] **Step 3: Proof**

Create `crm-frontend/src/components/artisans/ArtisansProof.tsx` :

```tsx
import { useTranslation } from 'react-i18next';

export function ArtisansProof() {
  const { t } = useTranslation();
  return (
    <section style={{ background: 'var(--ax-bg-card)', padding: '5rem 1.5rem', borderTop: '1px solid var(--ax-border)' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center' }}>
        <h2 style={{ fontSize: 'var(--ax-ts-h2)', color: 'var(--ax-ink)' }}>{t('artisans.proof.title')}</h2>
        <p style={{ fontSize: 'var(--ax-ts-lead)', color: 'var(--ax-ink-2)', marginTop: '1.25rem' }}>{t('artisans.proof.body')}</p>
        <p style={{ color: 'var(--ax-muted)', marginTop: '1.5rem', fontWeight: 500 }}>{t('artisans.proof.points')}</p>
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Offers**

Create `crm-frontend/src/components/artisans/ArtisansOffers.tsx` :

```tsx
import { useTranslation } from 'react-i18next';

export function ArtisansOffers() {
  const { t } = useTranslation();
  const cards = [
    { title: t('artisans.offers.lotTitle'), desc: t('artisans.offers.lotDesc') },
    { title: t('artisans.offers.subTitle'), desc: t('artisans.offers.subDesc') },
    { title: t('artisans.offers.verifTitle'), desc: t('artisans.offers.verifDesc') },
  ];
  return (
    <section id="offres" style={{ background: 'var(--ax-bg)', padding: '5rem 1.5rem' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <h2 style={{ fontSize: 'var(--ax-ts-h2)', color: 'var(--ax-ink)', textAlign: 'center', marginBottom: '2.5rem' }}>{t('artisans.offers.title')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
          {cards.map((c, i) => (
            <div key={i} style={{ background: 'var(--ax-bg-card)', border: '1px solid var(--ax-border)', borderRadius: 16, padding: '2rem', display: 'flex', flexDirection: 'column' }}>
              <h3 style={{ fontSize: 'var(--ax-ts-h3)', color: 'var(--ax-ink)', margin: '0 0 0.75rem' }}>{c.title}</h3>
              <p style={{ color: 'var(--ax-muted)', flex: 1 }}>{c.desc}</p>
              <div style={{ color: 'var(--ax-lead)', fontWeight: 700, margin: '1.25rem 0 1rem' }}>{t('artisans.offers.priceNote')}</div>
              <a href="#contact" style={{ background: 'var(--ax-lead-soft)', color: 'var(--ax-lead)', padding: '0.7rem 1.2rem', borderRadius: 10, textDecoration: 'none', fontWeight: 600, textAlign: 'center' }}>{t('artisans.offers.cta')}</a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 5: Segments (Pour qui)**

Create `crm-frontend/src/components/artisans/ArtisansSegments.tsx` :

```tsx
import { useTranslation } from 'react-i18next';

export function ArtisansSegments() {
  const { t } = useTranslation();
  const segs = [
    { title: t('artisans.who.energyTitle'), desc: t('artisans.who.energyDesc') },
    { title: t('artisans.who.insurerTitle'), desc: t('artisans.who.insurerDesc') },
    { title: t('artisans.who.realestateTitle'), desc: t('artisans.who.realestateDesc') },
    { title: t('artisans.who.platformTitle'), desc: t('artisans.who.platformDesc') },
  ];
  return (
    <section id="who" style={{ background: 'var(--ax-bg-soft)', padding: '5rem 1.5rem' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <h2 style={{ fontSize: 'var(--ax-ts-h2)', color: 'var(--ax-ink)', textAlign: 'center', marginBottom: '2.5rem' }}>{t('artisans.who.title')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
          {segs.map((s, i) => (
            <div key={i} style={{ borderLeft: '3px solid var(--ax-lead)', paddingLeft: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', color: 'var(--ax-ink)', margin: '0 0 0.4rem' }}>{s.title}</h3>
              <p style={{ color: 'var(--ax-muted)', margin: 0, fontSize: '0.95rem' }}>{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 6: HowItWorks**

Create `crm-frontend/src/components/artisans/ArtisansHowItWorks.tsx` :

```tsx
import { useTranslation } from 'react-i18next';

export function ArtisansHowItWorks() {
  const { t } = useTranslation();
  const steps = [
    { n: '1', title: t('artisans.how.step1Title'), desc: t('artisans.how.step1Desc') },
    { n: '2', title: t('artisans.how.step2Title'), desc: t('artisans.how.step2Desc') },
    { n: '3', title: t('artisans.how.step3Title'), desc: t('artisans.how.step3Desc') },
  ];
  return (
    <section style={{ background: 'var(--ax-bg)', padding: '5rem 1.5rem' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <h2 style={{ fontSize: 'var(--ax-ts-h2)', color: 'var(--ax-ink)', textAlign: 'center', marginBottom: '2.5rem' }}>{t('artisans.how.title')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' }}>
          {steps.map((s) => (
            <div key={s.n} style={{ textAlign: 'center' }}>
              <div style={{ width: 44, height: 44, borderRadius: 999, background: 'var(--ax-lead)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, margin: '0 auto 1rem' }}>{s.n}</div>
              <h3 style={{ fontSize: '1.1rem', color: 'var(--ax-ink)', margin: '0 0 0.4rem' }}>{s.title}</h3>
              <p style={{ color: 'var(--ax-muted)', margin: 0 }}>{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 7: Footer (dark autorisé)**

Create `crm-frontend/src/components/artisans/ArtisansFooter.tsx` :

```tsx
import { useTranslation } from 'react-i18next';

export function ArtisansFooter() {
  const { t } = useTranslation();
  return (
    <footer style={{ background: 'var(--ax-bg-dark)', color: 'var(--ax-on-dark)', padding: '3rem 1.5rem' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <span style={{ fontWeight: 800 }}>Allax Artisans</span>
        <span style={{ color: 'var(--ax-muted-2)' }}>{t('artisans.footer.tagline')}</span>
        <span style={{ color: 'var(--ax-muted-2)', fontSize: '0.85rem' }}>© Allax — {t('artisans.footer.rights')}</span>
      </div>
    </footer>
  );
}
```

- [ ] **Step 8: Vérifier TS de toutes les sections**

Run: `cd crm-frontend && npx tsc --noEmit 2>&1 | grep -iE "components/artisans" | head`
Expected: aucune sortie.

- [ ] **Step 9: Checkpoint** (`feat(artisans): landing sections (hero, proof, offers, segments, how, nav, footer)`)

---

## Task 5: Page + route

**Files:**
- Create: `crm-frontend/src/pages/ArtisansLanding.tsx`
- Modify: `crm-frontend/src/App.tsx`

- [ ] **Step 1: Page composée**

Create `crm-frontend/src/pages/ArtisansLanding.tsx` :

```tsx
import { useEffect, useRef } from 'react';
import { ArtisansNavbar } from '../components/artisans/ArtisansNavbar';
import { ArtisansHero } from '../components/artisans/ArtisansHero';
import { ArtisansProof } from '../components/artisans/ArtisansProof';
import { ArtisansOffers } from '../components/artisans/ArtisansOffers';
import { ArtisansSegments } from '../components/artisans/ArtisansSegments';
import { ArtisansHowItWorks } from '../components/artisans/ArtisansHowItWorks';
import { ArtisansContact } from '../components/artisans/ArtisansContact';
import { ArtisansFooter } from '../components/artisans/ArtisansFooter';

export default function ArtisansLanding() {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Allax Artisans — Réseau d\'artisans certifiés, assurés et vérifiés';
    return () => { document.title = prev; };
  }, []);

  // HashRouter : intercepte les ancres internes pour scroller au lieu de naviguer.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const handler = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;
      const el = document.getElementById(href.slice(1));
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    wrapper.addEventListener('click', handler);
    return () => wrapper.removeEventListener('click', handler);
  }, []);

  return (
    <div ref={wrapperRef} style={{ background: 'var(--ax-bg)', fontFamily: 'var(--ax-font)', minHeight: '100vh' }}>
      <ArtisansNavbar />
      <main>
        <ArtisansHero />
        <ArtisansProof />
        <ArtisansOffers />
        <ArtisansSegments />
        <ArtisansHowItWorks />
        <ArtisansContact />
      </main>
      <ArtisansFooter />
    </div>
  );
}
```

- [ ] **Step 2: Importer les styles Allax si nécessaire**

Vérifier que les tokens `--ax-*` sont chargés globalement (les CSS `allax-tokens.css`/`allax-globals.css` sont importés dans `src/index.css` ou `main.tsx`). Run: `cd crm-frontend && grep -rn "allax-tokens\|allax-globals" src/index.css src/main.tsx`. 
- Si présents → rien à faire.
- Si absents → ajouter `import './styles/allax-tokens.css';` dans `src/pages/ArtisansLanding.tsx` (en tête).

- [ ] **Step 3: Ajouter la route**

Dans `crm-frontend/src/App.tsx` :
- Ajouter l'import en haut, à côté des autres pages produit (ex. après `import { SocialMedia }`...) :
  ```ts
  import ArtisansLanding from './pages/ArtisansLanding';
  ```
- Ajouter la route dans le bloc des routes publiques (à côté de `/product/social-media`) :
  ```tsx
  <Route path="/product/artisans" element={<ArtisansLanding />} />
  ```

- [ ] **Step 4: Vérifier TS**

Run: `cd crm-frontend && npx tsc --noEmit 2>&1 | grep -iE "ArtisansLanding|App.tsx" | head`
Expected: aucune sortie.

- [ ] **Step 5: Vérification manuelle (à la main du user)**

Lancer le backend (`cd crm-backend && npm run start:dev`) + le front (`cd crm-frontend && npm run dev`), ouvrir `/#/product/artisans`. Vérifier : rendu light Allax, switch FR/EN bascule tous les textes, scroll ancres (Offres/Contact), formulaire de contact → succès, et qu'une ligne apparaît dans `ContactRequest`.
Expected : landing complète bilingue ; `node -e "...p.contactRequest.count()..."` passe de 0 à 1 après soumission.

- [ ] **Step 6: Checkpoint** (`feat(artisans): landing page + /product/artisans route`)

---

## Récapitulatif de couverture (self-review vs spec)

| Spec §                                  | Tâche(s)        |
|-----------------------------------------|-----------------|
| §2 Surface, route /product/artisans     | T5              |
| §2 Design system Allax, pas de dark     | T4, T5          |
| §3 Hero / Proof / Offers / Segments / How | T4            |
| §3 Navbar (switch FR/EN) / Footer       | T4              |
| §3 Contact (formulaire)                 | T3              |
| §4 Intake réel (ContactRequest + endpoint) | T1           |
| §2 i18n FR+EN, pas de hardcode          | T2 (+ tous via useTranslation) |

**Conformité aux invariants :** coordonnées vendues / docs jamais cédés (copie Proof + Offers) ; tarifs « Sur devis » (pas de chiffres inventés) ; tokens Allax only (pas de Fraunces/Geist) ; pas de section dark hors footer ; i18n des deux côtés.

## Notes de cohérence
- `ContactRequest` : mêmes champs en T1 (modèle + service + DTO).
- Base API front = `VITE_API_URL || http://localhost:3001/api` (préfixe `/api` du NestJS), endpoint `POST /buyer/contact` → `BuyerContactController` (T1, public, sans guard).
- Toutes les sections consomment le namespace `artisans` défini en T2 — vérifier que chaque clé `t('artisans.…')` utilisée dans T3/T4 existe bien dans T2 (fr ET en).
