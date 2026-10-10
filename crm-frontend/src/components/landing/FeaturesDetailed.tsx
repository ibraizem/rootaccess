import LeadsSection from './LeadsSection';
import CampaignsSection from './CampaignsSection';
import ArtisansSection from './ArtisansSection';
import VisioSection from './VisioSection';
import CalendarSection from './CalendarSection';
import KYCSection from './KYCSection';
import DataSection from './DataSection';

export default function FeaturesDetailed() {
    return (
        <div id="features" className="w-full">
            <LeadsSection />
            <CampaignsSection />
            <ArtisansSection />
            <VisioSection />
            <CalendarSection />
            <KYCSection />
            <DataSection />
        </div>
    );
}
