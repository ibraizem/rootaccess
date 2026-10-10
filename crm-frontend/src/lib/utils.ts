import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

/**
 * Nettoie un workspaceId en enlevant les préfixes/suffixes incorrects.
 * Exemples:
 * - ":1" -> "1"
 * - "corporate-workspace:1" -> "1"
 * - "corporate-workspace" -> "corporate-workspace"
 * - "1" -> "1"
 */
export function cleanWorkspaceId(id: string | null | undefined): string | null | undefined {
    if (!id) return id;
    const lastColonIndex = id.lastIndexOf(':');
    if (lastColonIndex !== -1) {
        const afterColon = id.substring(lastColonIndex + 1);
        // Si après le dernier ':' il y a un nombre, on garde cette partie
        if (afterColon && !isNaN(Number(afterColon))) {
            return afterColon;
        } else {
            // Sinon on prend tout avant le dernier ':'
            return id.substring(0, lastColonIndex) || id;
        }
    }
    return id;
}
