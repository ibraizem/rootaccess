// Re-export : la nav Allax legacy est remplacée par le Navbar de la Landing
// devlinkscrm (cohérence design avec la home `/`). Les pages marketing
// (Pricing, Products, Legal) qui faisaient `import { NavEditorial }` héritent
// automatiquement de la nouvelle nav sans modification.
export { default as NavEditorial } from '@/components/landing/Navbar';
