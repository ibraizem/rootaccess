import React, { useState, useEffect } from 'react';
import { Card } from '../components/ui/Card';
import {
  Calendar as CalendarIcon,
  Clock,
  Video,
  CheckCircle2,
  Users,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Star,
  Shield,
  Zap,
} from 'lucide-react';
import { format, addDays, isSameDay, isToday } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '../lib/utils';

// Types
interface EventTemplate {
  id: string;
  name: string;
  duration: number;
  description: string;
  price?: number;
  features: string[];
}

interface TimeSlot {
  time: string;
  available: boolean;
  agentName?: string;
}

interface PublicBookingPageProps {
  workspaceId: string;
  branding?: {
    logo?: string;
    primaryColor?: string;
    companyName?: string;
  };
}

// Mock data - would come from API
const eventTemplates: EventTemplate[] = [
  {
    id: '1',
    name: 'Consultation Découverte',
    duration: 30,
    description: 'Premier contact pour comprendre vos besoins',
    price: 0,
    features: ['Analyse gratuite', 'Recommandations personnalisées', 'Plan d\'action'],
  },
  {
    id: '2',
    name: 'Audit Technique',
    duration: 60,
    description: 'Diagnostic complet de votre infrastructure',
    price: 150,
    features: ['Audit complet', 'Rapport détaillé', 'Session de suivi'],
  },
  {
    id: '3',
    name: 'Démonstration Produit',
    duration: 45,
    description: 'Présentation interactive de nos solutions',
    price: 0,
    features: ['Demo live', 'Questions-réponses', 'Documentation'],
  },
];

const generateTimeSlots = (date: Date): TimeSlot[] => {
  const slots: TimeSlot[] = [];
  const startHour = 9;
  const endHour = 18;

  for (let hour = startHour; hour < endHour; hour++) {
    for (let minute = 0; minute < 60; minute += 30) {
      const time = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
      // Simulate availability - would come from API
      const available = Math.random() > 0.3;
      slots.push({
        time,
        available,
        agentName: available ? `Agent ${Math.floor(Math.random() * 3) + 1}` : undefined,
      });
    }
  }

  return slots;
};

export const PublicBookingPage: React.FC<PublicBookingPageProps> = ({
  workspaceId,
  branding,
}) => {
  const [selectedTemplate, setSelectedTemplate] = useState<EventTemplate | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [customerInfo, setCustomerInfo] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    notes: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);

  // Generate week days
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(currentWeek, i));

  useEffect(() => {
    if (selectedDate) {
      setTimeSlots(generateTimeSlots(selectedDate));
    }
  }, [selectedDate]);

  const handleTemplateSelect = (template: EventTemplate) => {
    setSelectedTemplate(template);
    setCurrentStep(2);
  };

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
    setSelectedSlot(null);
  };

  const handleSlotSelect = (slot: TimeSlot) => {
    if (slot.available) {
      setSelectedSlot(slot.time);
      setCurrentStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate || !selectedDate || !selectedSlot) return;

    setIsSubmitting(true);

    try {
      // API call would go here
      const bookingData = {
        templateId: selectedTemplate.id,
        date: format(selectedDate, 'yyyy-MM-dd'),
        time: selectedSlot,
        customer: customerInfo,
      };

      console.log('Booking submitted:', bookingData);

      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));

      setCurrentStep(5); // Success step
    } catch (error) {
      console.error('Booking failed:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetBooking = () => {
    setCurrentStep(1);
    setSelectedTemplate(null);
    setSelectedDate(new Date());
    setSelectedSlot(null);
    setCustomerInfo({
      name: '',
      email: '',
      phone: '',
      company: '',
      notes: '',
    });
  };

  const primaryColor = branding?.primaryColor || '#3b82f6';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {branding?.logo ? (
                <img src={branding.logo} alt="Logo" className="h-8 w-auto" />
              ) : (
                <div className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: primaryColor }}>
                  <CalendarIcon className="h-5 w-5 text-white" />
                </div>
              )}
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  {branding?.companyName || 'Réservez votre rendez-vous'}
                </h1>
                <p className="text-sm text-slate-500">Planification en ligne simple et rapide</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm text-slate-600">
              <div className="flex items-center gap-1">
                <Shield className="h-4 w-4" />
                <span>Sécurisé</span>
              </div>
              <div className="flex items-center gap-1">
                <Zap className="h-4 w-4" />
                <span>Instantané</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Steps */}
          <div className="lg:col-span-2">
            {/* Progress Steps */}
            <div className="mb-8">
              <div className="flex items-center justify-between">
                {[1, 2, 3, 4, 5].map((step) => (
                  <div key={step} className="flex items-center">
                    <div
                      className={cn(
                        'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors',
                        currentStep >= step
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                      )}
                    >
                      {currentStep > step ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        step
                      )}
                    </div>
                    {step < 5 && (
                      <div
                        className={cn(
                          'w-12 h-1 mx-2 transition-colors',
                          currentStep > step ? 'bg-blue-600' : 'bg-slate-200'
                        )}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="flex justify-between mt-2 text-xs text-slate-600">
                <span>Service</span>
                <span>Date</span>
                <span>Créneau</span>
                <span>Infos</span>
                <span>Confirmation</span>
              </div>
            </div>

            {/* Step 1: Select Service */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-slate-900">Choisissez votre service</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {eventTemplates.map((template) => (
                    <Card
                      key={template.id}
                      className={cn(
                        'p-6 cursor-pointer transition-all hover:shadow-lg border-2',
                        selectedTemplate?.id === template.id
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-slate-200 hover:border-blue-300'
                      )}
                      onClick={() => handleTemplateSelect(template)}
                    >
                      <div className="flex justify-between items-start mb-4">
                        <h3 className="text-lg font-bold text-slate-900">{template.name}</h3>
                        {template.price !== undefined && (
                          <span className="text-lg font-bold text-blue-600">
                            {template.price === 0 ? 'Gratuit' : `${template.price}€`}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mb-4">{template.description}</p>
                      <div className="flex items-center gap-2 text-sm text-slate-500 mb-4">
                        <Clock className="h-4 w-4" />
                        <span>{template.duration} minutes</span>
                      </div>
                      <div className="space-y-2">
                        {template.features.map((feature, index) => (
                          <div key={index} className="flex items-center gap-2 text-sm">
                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Step 2: Select Date */}
            {currentStep === 2 && selectedTemplate && (
              <div className="space-y-6">
                <div className="flex items-center gap-4 mb-6">
                  <button
                    onClick={() => setCurrentWeek(addDays(currentWeek, -7))}
                    className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-2xl font-bold text-slate-900">
                    {format(currentWeek, 'MMMM yyyy', { locale: fr })}
                  </h2>
                  <button
                    onClick={() => setCurrentWeek(addDays(currentWeek, 7))}
                    className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-4">
                  {weekDays.map((day, index) => {
                    const isPast = day.getTime() < new Date().setHours(0, 0, 0, 0);
                    const isSelected = isSameDay(day, selectedDate);
                    const isTodayDay = isToday(day);

                    return (
                      <button
                        key={index}
                        onClick={() => !isPast && handleDateSelect(day)}
                        disabled={isPast}
                        className={cn(
                          'p-4 rounded-xl border-2 transition-all',
                          isSelected
                            ? 'border-blue-500 bg-blue-50 text-blue-600'
                            : isTodayDay
                              ? 'border-blue-200 bg-blue-100 text-blue-700'
                              : isPast
                                ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                                : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                        )}
                      >
                        <div className="text-center">
                          <div className="text-xs font-medium uppercase mb-1">
                            {format(day, 'EEE', { locale: fr })}
                          </div>
                          <div className="text-lg font-bold">{format(day, 'd')}</div>
                          <div className="text-xs">
                            {format(day, 'MMM', { locale: fr })}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-center mt-6">
                  <button
                    onClick={() => setCurrentStep(1)}
                    className="text-slate-600 hover:text-slate-800 font-medium"
                  >
                    ← Retour aux services
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Select Time Slot */}
            {currentStep === 3 && selectedTemplate && selectedDate && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-slate-900">
                  Créneaux disponibles le {format(selectedDate, 'd MMMM yyyy', { locale: fr })}
                </h2>

                <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                  {timeSlots.map((slot, index) => (
                    <button
                      key={index}
                      onClick={() => handleSlotSelect(slot)}
                      disabled={!slot.available}
                      className={cn(
                        'p-3 rounded-lg border-2 transition-all text-center',
                        selectedSlot === slot.time
                          ? 'border-blue-500 bg-blue-50 text-blue-600'
                          : slot.available
                            ? 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                            : 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                      )}
                    >
                      <div className="font-medium">{slot.time}</div>
                      {slot.agentName && (
                        <div className="text-xs text-slate-500 mt-1">
                          avec {slot.agentName}
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                <div className="flex justify-between mt-6">
                  <button
                    onClick={() => setCurrentStep(2)}
                    className="text-slate-600 hover:text-slate-800 font-medium"
                  >
                    ← Changer de date
                  </button>
                </div>
              </div>
            )}

            {/* Step 4: Customer Information */}
            {currentStep === 4 && selectedTemplate && selectedDate && selectedSlot && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-slate-900">Vos informations</h2>

                <Card className="p-6">
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Nom complet *
                        </label>
                        <input
                          type="text"
                          required
                          value={customerInfo.name}
                          onChange={(e) => setCustomerInfo(prev => ({ ...prev, name: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="Jean Dupont"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Email *
                        </label>
                        <input
                          type="email"
                          required
                          value={customerInfo.email}
                          onChange={(e) => setCustomerInfo(prev => ({ ...prev, email: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="jean.dupont@email.com"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Téléphone
                        </label>
                        <input
                          type="tel"
                          value={customerInfo.phone}
                          onChange={(e) => setCustomerInfo(prev => ({ ...prev, phone: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="+33 6 12 34 56 78"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Entreprise
                        </label>
                        <input
                          type="text"
                          value={customerInfo.company}
                          onChange={(e) => setCustomerInfo(prev => ({ ...prev, company: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="Nom de votre entreprise"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Notes (optionnel)
                      </label>
                      <textarea
                        value={customerInfo.notes}
                        onChange={(e) => setCustomerInfo(prev => ({ ...prev, notes: e.target.value }))}
                        rows={3}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="Informations complémentaires..."
                      />
                    </div>

                    <div className="flex justify-between">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="text-slate-600 hover:text-slate-800 font-medium"
                      >
                        ← Retour aux créneaux
                      </button>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                            Réservation...
                          </>
                        ) : (
                          <>
                            Confirmer la réservation
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {/* Step 5: Confirmation */}
            {currentStep === 5 && (
              <div className="space-y-6">
                <Card className="p-8 text-center">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 className="h-8 w-8 text-green-600" />
                  </div>

                  <h2 className="text-2xl font-bold text-slate-900 mb-4">
                    Réservation confirmée !
                  </h2>

                  <div className="bg-slate-50 rounded-lg p-4 mb-6 text-left">
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Service:</span>
                        <span className="font-medium">{selectedTemplate?.name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Date:</span>
                        <span className="font-medium">
                          {selectedDate && format(selectedDate, 'd MMMM yyyy', { locale: fr })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Heure:</span>
                        <span className="font-medium">{selectedSlot}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Durée:</span>
                        <span className="font-medium">{selectedTemplate?.duration} minutes</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-slate-600 mb-6">
                    Un email de confirmation a été envoyé à {customerInfo.email}
                  </p>

                  <div className="flex gap-4 justify-center">
                    <button
                      onClick={resetBooking}
                      className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
                    >
                      Nouvelle réservation
                    </button>
                  </div>
                </Card>
              </div>
            )}
          </div>

          {/* Right Column - Summary */}
          <div className="lg:col-span-1">
            <Card className="p-6 sticky top-4">
              <h3 className="text-lg font-bold text-slate-900 mb-4">Récapitulatif</h3>

              {selectedTemplate && (
                <div className="space-y-4 mb-6">
                  <div>
                    <div className="font-medium text-slate-900 mb-1">{selectedTemplate.name}</div>
                    <div className="text-sm text-slate-600">{selectedTemplate.description}</div>
                    <div className="flex items-center gap-2 mt-2 text-sm text-slate-500">
                      <Clock className="h-4 w-4" />
                      <span>{selectedTemplate.duration} minutes</span>
                      {selectedTemplate.price !== undefined && (
                        <span className="ml-auto font-medium text-blue-600">
                          {selectedTemplate.price === 0 ? 'Gratuit' : `${selectedTemplate.price}€`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {selectedDate && (
                <div className="space-y-2 mb-6">
                  <div className="text-sm font-medium text-slate-700">Date sélectionnée</div>
                  <div className="text-lg font-bold text-slate-900">
                    {format(selectedDate, 'EEEE d MMMM yyyy', { locale: fr })}
                  </div>
                </div>
              )}

              {selectedSlot && (
                <div className="space-y-2 mb-6">
                  <div className="text-sm font-medium text-slate-700">Créneau sélectionné</div>
                  <div className="text-lg font-bold text-slate-900">{selectedSlot}</div>
                </div>
              )}

              <div className="border-t pt-4">
                <h4 className="font-medium text-slate-900 mb-3">Pourquoi nous choisir ?</h4>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <Star className="h-5 w-5 text-yellow-500 mt-0.5" />
                    <div>
                      <div className="font-medium text-sm">Experts certifiés</div>
                      <div className="text-xs text-slate-600">Professionnels expérimentés</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Shield className="h-5 w-5 text-blue-500 mt-0.5" />
                    <div>
                      <div className="font-medium text-sm">Paiement sécurisé</div>
                      <div className="text-xs text-slate-600">Transactions cryptées</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Zap className="h-5 w-5 text-green-500 mt-0.5" />
                    <div>
                      <div className="font-medium text-sm">Confirmation instantanée</div>
                      <div className="text-xs text-slate-600">Email immédiat</div>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};
