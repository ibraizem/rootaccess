import React, { useState, useMemo } from 'react';
import { Lead, EmailEvent } from '../services/api';
import { ArrowUpDown, Mail, Eye, MousePointerClick, AlertCircle } from 'lucide-react';

interface CampaignLeadsTableProps {
  leads: Lead[];
  emailEvents: EmailEvent[];
}

// Helper to determine aggregated email status for a lead
const getAggregatedEmailStatus = (leadId: string, events: EmailEvent[]) => {
  const leadEvents = events.filter(event => event.leadId === leadId);

  if (leadEvents.some(event => event.type === 'email.clicked')) {
    return { status: 'Clicked', icon: <MousePointerClick size={16} className="text-green-500" /> };
  }
  if (leadEvents.some(event => event.type === 'email.opened')) {
    return { status: 'Opened', icon: <Eye size={16} className="text-blue-500" /> };
  }
  if (leadEvents.some(event => event.type === 'email.delivered')) {
    return { status: 'Delivered', icon: <Mail size={16} className="text-purple-500" /> };
  }
  if (leadEvents.some(event => event.type.startsWith('email.bounce') || event.type.startsWith('email.complained'))) {
    return { status: 'Bounced/Complained', icon: <AlertCircle size={16} className="text-red-500" /> };
  }
  if (leadEvents.some(event => event.type === 'email.sent')) {
    return { status: 'Sent', icon: <Mail size={16} className="text-slate-500" /> };
  }
  return { status: 'No Email Sent', icon: <Mail size={16} className="text-slate-300" /> };
};


export const CampaignLeadsTable: React.FC<CampaignLeadsTableProps> = ({ leads, emailEvents }) => {
  const [sortConfig, setSortConfig] = useState<{ key: keyof Lead | 'emailStatus'; direction: 'ascending' | 'descending' } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const sortedLeads = useMemo(() => {
    let sortableLeads = [...leads];
    if (sortConfig !== null) {
      sortableLeads.sort((a, b) => {
        let aValue: any;
        let bValue: any;

        if (sortConfig.key === 'emailStatus') {
          aValue = getAggregatedEmailStatus(a.id, emailEvents).status;
          bValue = getAggregatedEmailStatus(b.id, emailEvents).status;
        } else {
          aValue = a[sortConfig.key];
          bValue = b[sortConfig.key];
        }

        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableLeads;
  }, [leads, emailEvents, sortConfig]);

  const filteredLeads = useMemo(() => {
    return sortedLeads.filter(lead =>
      lead.contactName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.status.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [sortedLeads, searchTerm]);

  const requestSort = (key: keyof Lead | 'emailStatus') => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: keyof Lead | 'emailStatus') => {
    if (!sortConfig || sortConfig.key !== key) {
      return null;
    }
    return sortConfig.direction === 'ascending' ? ' ⬆' : ' ⬇';
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg shadow border border-slate-200 dark:border-slate-800">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800">
        <input
          type="text"
          placeholder="Rechercher des leads..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-slate-900 dark:text-slate-100"
        />
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
          <thead className="bg-slate-50 dark:bg-slate-800">
            <tr>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer"
                onClick={() => requestSort('contactName')}
              >
                Nom {getSortIndicator('contactName')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer"
                onClick={() => requestSort('email')}
              >
                Email {getSortIndicator('email')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer"
                onClick={() => requestSort('status')}
              >
                Statut Lead {getSortIndicator('status')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer"
                onClick={() => requestSort('emailStatus')}
              >
                Statut Email {getSortIndicator('emailStatus')}
              </th>
              <th
                scope="col"
                className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer"
                onClick={() => requestSort('value')}
              >
                Valeur {getSortIndicator('value')}
              </th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {filteredLeads.length > 0 ? (
              filteredLeads.map((lead) => {
                const emailStatus = getAggregatedEmailStatus(lead.id, emailEvents);
                return (
                  <tr key={lead.id} className="hover:bg-slate-50 dark:hover:bg-slate-800">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-slate-100">
                      {lead.contactName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-300">
                      {lead.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-300">
                      {lead.status}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-300 flex items-center gap-2">
                      {emailStatus.icon} {emailStatus.status}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-300">
                      {lead.value ? lead.value.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) : '-'}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={5} className="px-6 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                  Aucun lead pour cette campagne ou ne correspond à la recherche.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
