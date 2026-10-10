import * as Joi from "joi";

export const validationSchema = Joi.object({
  // Application
  PORT: Joi.number().default(3001),
  NODE_ENV: Joi.string()
    .valid("development", "production", "test")
    .default("development"),

  // Database
  DATABASE_URL: Joi.string().required(),

  // Better Auth
  BETTER_AUTH_SECRET: Joi.string().required(),
  BETTER_AUTH_URL: Joi.string().uri().required(),

  // SMTP — optionnels en dev (les services email fonctionnent en mode dégradé
  // sans SMTP : log + skip envoi réel). Requis en prod via override dans
  // l'env spécifique.
  SMTP_HOST: Joi.string().optional(),
  SMTP_PORT: Joi.number().optional(),
  SMTP_USER: Joi.string().optional(),
  SMTP_PASS: Joi.string().optional(),
  MAIL_FROM: Joi.string().email().optional(),

  // Webhooks
  RESEND_WEBHOOK_SECRET: Joi.string().optional(),

  // LiveKit
  LIVEKIT_API_URL: Joi.string().uri().optional(),
  LIVEKIT_API_KEY: Joi.string().optional(),
  LIVEKIT_API_SECRET: Joi.string().optional(),

  // Frontend URL (pour les liens dans les emails)
  FRONTEND_URL: Joi.string().uri().optional(),

  // Stripe
  STRIPE_SECRET_KEY: Joi.string().optional(),
  STRIPE_PUBLISHABLE_KEY: Joi.string().optional(),
  STRIPE_WEBHOOK_SECRET: Joi.string().optional(),

  // RA backend (wholesale Allax → RA). Toutes les requêtes proxy `/api/allax/*`
  // sont signées avec `X-API-Key: <RA_ALLAX_API_KEY>` qui pointe sur l'org
  // RA `allax-saas` (cf. migrations/20260524_allax_saas_serviceaccount.sql).
  RA_API_URL: Joi.string().uri().default('http://localhost:3000'),
  RA_ALLAX_API_KEY: Joi.string().default('ra_allax_dev_change_me_in_prod_via_dashboard_keys'),
});
