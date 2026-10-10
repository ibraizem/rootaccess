import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { StatsMarquee } from '../ui/StatsMarquee';

/**
 * Layout public standard (Landing, Login, Pages Produits...)
 * Inclut la navigation globale et le pied de page marketing.
 */
export function PublicLayout() {
    return (
        <div className="ra-terminal flex flex-col min-h-screen">
            <StatsMarquee />
            <Navbar />
            <main className="flex-1">
                <Outlet />
            </main>
            <Footer />
        </div>
    );
}
