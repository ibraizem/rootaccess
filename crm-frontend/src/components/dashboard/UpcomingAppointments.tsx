import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, Video, User, MapPin, Clock, ArrowRight, Video as VideoIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import api from '../../services/api';
import { format, parseISO, isToday } from 'date-fns';
import { fr } from 'date-fns/locale';

export const UpcomingAppointments: React.FC = () => {
    const [appointments, setAppointments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchUpcoming();
    }, []);

    const fetchUpcoming = async () => {
        try {
            const data = await api.getUpcomingAppointments();
            setAppointments(data);
        } catch (error) {
            console.error("Failed to fetch upcoming appointments", error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <Card className="h-full animate-pulse">
                <div className="h-6 w-1/3 bg-slate-200 dark:bg-slate-700 rounded mb-4"></div>
                <div className="space-y-4">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="h-20 w-full bg-slate-100 dark:bg-slate-800 rounded-xl"></div>
                    ))}
                </div>
            </Card>
        );
    }

    return (
        <Card className="h-full border-l-4 border-l-indigo-500 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm relative overflow-hidden group p-3">
            <div className="flex justify-between items-center mb-3">
                <h3 className="text-[10px] font-black text-slate-900 dark:text-white uppercase tracking-widest flex items-center gap-1.5">
                    <Calendar size={14} className="text-indigo-500" /> Prochains RDV
                </h3>
                <span className="text-[9px] font-black bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded-full uppercase">
                    {appointments.length} À VENIR
                </span>
            </div>

            <div className="space-y-2">
                {appointments.length > 0 ? (
                    appointments.map((appt, idx) => {
                        const startTime = parseISO(appt.startTime);
                        return (
                            <motion.div
                                key={appt.id}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: idx * 0.1 }}
                                className="p-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-indigo-500/30 transition-all group/item"
                            >
                                <div className="flex items-start justify-between">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5 mb-0.5">
                                            <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${isToday(startTime) ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                                                {isToday(startTime) ? "Aujourd'hui" : format(startTime, 'd MMM', { locale: fr })}
                                            </span>
                                            <span className="text-[10px] font-bold text-slate-900 dark:text-white">
                                                {format(startTime, 'HH:mm')}
                                            </span>
                                        </div>
                                        <h4 className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                                            {appt.lead?.contactName || "Client inconnu"}
                                        </h4>
                                        <p className="text-[9px] text-slate-500 truncate flex items-center gap-1">
                                            <MapPin size={8} /> {appt.lead?.company || "Entreprise"}
                                        </p>
                                    </div>

                                    {appt.meetingUrl && (
                                        <Link
                                            to={`/meeting/${appt.id}`}
                                            className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                        >
                                            <VideoIcon size={12} />
                                        </Link>
                                    )}
                                </div>
                            </motion.div>
                        );
                    })
                ) : (
                    <div className="py-4 text-center bg-slate-50 dark:bg-slate-800/20 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        <Clock size={20} className="mx-auto text-slate-300 mb-1" />
                        <p className="text-[9px] font-medium text-slate-500 uppercase tracking-widest leading-none">Aucun RDV planifié</p>
                    </div>
                )}
            </div>

            <Button
                variant="ghost"
                size="sm"
                className="w-full mt-3 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-indigo-600 px-2 py-1 h-auto"
                onClick={() => window.location.href = '/appointments'}
            >
                Voir tout l'agenda <ArrowRight size={12} className="ml-1" />
            </Button>

            {/* Decorative circles */}
            <div className="absolute -right-8 -bottom-8 w-24 h-24 bg-indigo-500/5 blur-3xl rounded-full pointer-events-none" />
        </Card>
    );
};
