import React from 'react';
import { motion } from 'framer-motion';
import { ProductionTable } from './ProductionTable';
import { DashboardKPI } from './DashboardKPI';
import { Target, CheckCircle2, TrendingUp, Clock } from 'lucide-react';
import { getWorkflowTerm } from '../../lib/workflowTerms';

interface DashboardOrdersProps {
    cockpit: any;
}

export const DashboardOrders: React.FC<DashboardOrdersProps> = ({ cockpit }) => {
    const { healthBandeau, productionByOrder, funnel, globalType } = cockpit;
    const meetingsCount = funnel?.data?.RDV_PLANIFIE || 0;

    const terms = getWorkflowTerm(globalType);

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
        >
            {/* KPIs spécifiques aux Commandes/UR */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <DashboardKPI
                    index={0}
                    title="Performance Réelle"
                    value={`${Math.round(healthBandeau.realizedPercent)}%`}
                    subValue="/ OBJECTIF"
                    icon={Target}
                    color={healthBandeau.realizedPercent > 95 ? 'green' : healthBandeau.realizedPercent > 70 ? 'orange' : 'red'}
                    progress={healthBandeau.realizedPercent}
                />
                <DashboardKPI
                    index={1}
                    title={terms.produced}
                    value={healthBandeau.urValidees}
                    subValue={`/ ${healthBandeau.urCommandees} (OBJECTIFS)`}
                    icon={CheckCircle2}
                    color="blue"
                    progress={(healthBandeau.urValidees / (healthBandeau.urCommandees || 1)) * 100}
                />
                <DashboardKPI
                    index={2}
                    title="Rendez-vous planifiés"
                    value={meetingsCount}
                    subValue="TOTAL PLANIFIÉS"
                    icon={TrendingUp}
                    color="indigo"
                />
                <DashboardKPI
                    index={3}
                    title={terms.inProgress}
                    value={healthBandeau.urInProgress}
                    subValue="TOTAL EN COURS"
                    icon={Clock}
                    color="purple"
                    progress={(healthBandeau.urInProgress / (healthBandeau.urCommandees || 1)) * 100}
                />
            </div>

            {/* Production Table */}
            <div>
                <ProductionTable orders={productionByOrder} />
            </div>
        </motion.div>
    );
};
