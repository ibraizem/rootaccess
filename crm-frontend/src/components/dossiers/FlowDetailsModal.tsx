import React from 'react';
import { Modal } from '../../components/ui/Modal';
import { CdoWithProcess } from '../../pages/DossiersResultats.types';
import { Card } from '../../components/ui/Card';

interface FlowDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCdo: CdoWithProcess | null;
}

export const FlowDetailsModal: React.FC<FlowDetailsModalProps> = ({
  isOpen,
  onClose,
  selectedCdo
}) => {
  if (!selectedCdo) return null;

  const process = selectedCdo.processes?.[0];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Flux de Production - ${selectedCdo.name}`}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6 p-6">
        {/* CDO Information */}
        <Card className="p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider mb-3">Informations du dossier</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500">Nom du dossier</p>
              <p className="font-medium">{selectedCdo.name}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">ID</p>
              <p className="font-medium font-mono text-sm">{selectedCdo.id}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Date de création</p>
              <p className="font-medium">
                {new Date(selectedCdo.createdAt).toLocaleDateString('fr-FR')}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Dernière modification</p>
              <p className="font-medium">
                {new Date(selectedCdo.updatedAt).toLocaleDateString('fr-FR')}
              </p>
            </div>
          </div>
        </Card>

        {/* Process Configuration */}
        {process && (
          <Card className="p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider mb-3">Configuration du processus</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Nom du processus</p>
                <p className="font-medium">{process.name}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Code</p>
                <p className="font-medium font-mono">{process.code}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Prix unitaire HT</p>
                <p className="font-medium">{process.unitPriceHT || 0} €</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Statut déclencheur</p>
                <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded-md text-sm italic">
                  {process.triggerStatus || '-'}
                </span>
              </div>
              <div>
                <p className="text-sm text-gray-500">SLA cible (minutes)</p>
                <p className="font-medium">{process.slaTargetMin} min</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Statut actif</p>
                <span className={`px-2 py-1 rounded-md text-sm ${process.isActive
                  ? 'bg-green-100 text-green-700'
                  : 'bg-yellow-100 text-yellow-700'
                  }`}>
                  {process.isActive ? 'Actif' : 'Inactif'}
                </span>
              </div>
            </div>

            {process.description && (
              <div className="mt-4">
                <p className="text-sm text-gray-500">Description</p>
                <p className="font-medium mt-1">{process.description}</p>
              </div>
            )}
          </Card>
        )}

        {/* Custom Statuses */}
        {process?.customStatuses && process.customStatuses.length > 0 && (
          <Card className="p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider mb-3">Statuts personnalisés</h3>
            <div className="flex flex-wrap gap-2">
              {process.customStatuses.map((status, index) => (
                <span key={index} className="px-2 py-1 bg-gray-100 text-gray-700 rounded-md text-sm border border-gray-300">
                  {status}
                </span>
              ))}
            </div>
          </Card>
        )}

        {/* Checklist Template */}
        {process?.checklistTemplates?.[0]?.items && (
          <Card className="p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider mb-3">Modèle de checklist</h3>
            <div className="space-y-2">
              {process.checklistTemplates[0].items?.map((item, index) => (
                <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm bg-gray-200 px-2 py-1 rounded">
                      {item.code}
                    </span>
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <span className={`px-2 py-1 rounded-md text-sm ${item.required
                    ? 'bg-yellow-100 text-yellow-700'
                    : 'bg-gray-100 text-gray-700'
                    }`}>
                    {item.required ? 'Obligatoire' : 'Optionnel'}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Statistics */}
        <Card className="p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider mb-3">Statistiques</h3>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <p className="text-base font-black text-blue-600">
                {selectedCdo._count?.processes || 0}
              </p>
              <p className="text-sm text-slate-500">Processus</p>
            </div>
            <div className="text-center">
              <p className="text-base font-black text-blue-600">
                {selectedCdo._count?.leads || 0}
              </p>
              <p className="text-sm text-slate-500">Leads associés</p>
            </div>
            <div className="text-center">
              <p className="text-base font-black text-blue-600">
                {selectedCdo.orders?.length || 0}
              </p>
              <p className="text-sm text-slate-500">Commandes</p>
            </div>
          </div>
        </Card>

        {/* Action Buttons */}
        <div className="flex justify-end gap-3 pt-4 border-t">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            Fermer
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default FlowDetailsModal;