import { motion } from 'framer-motion';
import { PlugZap } from 'lucide-react';

type Integration = {
    name: string;
    logo: string;
    color: string;
    category: string;
    isPopular?: boolean;
    isNew?: boolean;
}

const CRM_INTEGRATIONS: Integration[] = [
    { name: 'OnOff Business', logo: '/integrations/onoff.jpg', color: 'from-green-500 to-green-600', category: 'telephonie', isPopular: true },
    { name: 'Aircall', logo: '/integrations/aircall.svg', color: 'from-orange-500 to-red-500', category: 'telephonie', isPopular: true },
    { name: 'Outlook', logo: '/integrations/outlook.svg', color: 'from-blue-500 to-cyan-500', category: 'email' },
    { name: 'Microsoft Teams', logo: '/integrations/teams.jpg', color: 'from-purple-500 to-pink-500', category: 'collaboration' },
    { name: 'DocuSign', logo: '/integrations/docusign.png', color: 'from-green-500 to-emerald-500', category: 'signature' },
    { name: 'Yousign', logo: '/integrations/yousign.png', color: 'from-blue-500 to-cyan-500', category: 'signature' },
    { name: 'Google Calendar', logo: '/integrations/google-calendar.png', color: 'from-yellow-500 to-orange-500', category: 'agenda' },
];

const SOCIAL_PROVIDERS: Integration[] = [
    { name: 'LinkedIn', logo: '/integrations/linkedin.svg', color: 'from-blue-600 to-blue-700', category: 'social', isPopular: true },
    { name: 'X (Twitter)', logo: '/integrations/x.svg', color: 'from-gray-800 to-gray-900', category: 'social' },
    { name: 'Instagram', logo: '/integrations/instagram.svg', color: 'from-pink-500 to-purple-600', category: 'social' },
    { name: 'Facebook', logo: '/integrations/facebook.svg', color: 'from-blue-600 to-blue-700', category: 'social' },
    { name: 'YouTube', logo: '/integrations/youtube.svg', color: 'from-red-500 to-red-600', category: 'social' },
    { name: 'TikTok', logo: '/integrations/tiktok.svg', color: 'from-gray-900 to-gray-800', category: 'social' },
    { name: 'Pinterest', logo: '/integrations/pinterest.svg', color: 'from-red-600 to-red-700', category: 'social' },
    { name: 'Slack', logo: '/integrations/slack.png', color: 'from-purple-500 to-pink-500', category: 'communication' },
    { name: 'Discord', logo: '/integrations/discord.svg', color: 'from-indigo-500 to-indigo-600', category: 'social' },
    { name: 'Telegram', logo: '/integrations/telegram.svg', color: 'from-blue-400 to-blue-500', category: 'social' },
    { name: 'Reddit', logo: '/integrations/reddit.svg', color: 'from-orange-500 to-orange-600', category: 'social' },
    { name: 'Bluesky', logo: '/integrations/bluesky.svg', color: 'from-blue-400 to-blue-500', category: 'social' },
    { name: 'Mastodon', logo: '/integrations/mastodon.svg', color: 'from-purple-500 to-purple-600', category: 'social' },
    { name: 'WordPress', logo: '/integrations/wordpress.svg', color: 'from-blue-500 to-blue-600', category: 'social' },
    { name: 'Medium', logo: '/integrations/medium.svg', color: 'from-gray-700 to-gray-800', category: 'social' },
];

export default function IntegrationsCard() {
    return (
        <div className="w-full h-full flex flex-col items-center justify-center relative overflow-hidden p-8">
            <div className="relative z-10 w-full max-w-2xl space-y-8">
                <motion.div
                    className="text-center space-y-3"
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                >
                    <div className="flex items-center justify-center gap-4 mb-4">
                        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-linear-to-br from-blue-500 to-cyan-600 shadow-lg shadow-blue-500/30">
                            <PlugZap className="w-7 h-7 text-white" />
                        </div>
                        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-linear-to-r from-blue-600 via-cyan-600 to-sky-500 bg-clip-text text-transparent drop-shadow-sm">
                            Connectez vos outils
                        </h2>
                    </div>
                    <p className="text-base sm:text-lg text-slate-600 font-medium">
                        7 intégrations CRM + 15 réseaux sociaux
                    </p>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.3 }}
                    className="grid grid-cols-5 gap-4 justify-items-center"
                >
                    {[...CRM_INTEGRATIONS, ...SOCIAL_PROVIDERS].map((integration, index) => (
                        <motion.div
                            key={index}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{
                                delay: 0.5 + index * 0.05,
                                duration: 0.3
                            }}
                            whileHover={{ scale: 1.1, rotate: 2 }}
                            className="group cursor-pointer relative z-10"
                            title={integration.name}
                        >
                            <div className="relative">
                                <div className="w-20 h-20 aspect-square rounded-xl flex items-center justify-center bg-white/80 backdrop-blur-sm shadow-sm hover:shadow-xl border border-white/60 transition-all duration-300 relative overflow-hidden p-4 group-hover:border-blue-300">
                                    <div className="absolute inset-0 bg-linear-to-br from-white/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                                    <img
                                        src={integration.logo}
                                        alt={`Logo ${integration.name}`}
                                        className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-110 drop-shadow-sm"
                                    />
                                </div>
                                {integration.isPopular && (
                                    <div className="absolute -top-2 -right-2 w-6 h-6 bg-linear-to-br from-amber-400 to-orange-500 rounded-full flex items-center justify-center shadow-lg border-2 border-white z-20 transform rotate-12">
                                        <span className="text-[10px] text-white drop-shadow-sm">★</span>
                                    </div>
                                )}
                                {integration.isNew && (
                                    <div className="absolute -top-2 -right-2 px-2 py-0.5 bg-linear-to-r from-emerald-500 to-teal-600 rounded-full shadow-lg border-2 border-white z-20">
                                        <span className="text-[8px] text-white font-extrabold tracking-wide">NEW</span>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    ))}
                </motion.div>

                <div className="grid grid-cols-3 gap-4 px-8">
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.2 }}
                        className="bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-white/50 text-center shadow-sm hover:scale-105 transition-transform duration-300 hover:border-blue-200 hover:shadow-md"
                    >
                        <div className="text-xl font-extrabold text-slate-800">22</div>
                        <div className="text-[11px] text-slate-500 font-medium uppercase tracking-wide">Intégrations</div>
                    </motion.div>
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.3 }}
                        className="bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-white/50 text-center shadow-sm hover:scale-105 transition-transform duration-300 hover:border-blue-200 hover:shadow-md"
                    >
                        <div className="text-xl font-extrabold text-slate-800">Temps réel</div>
                        <div className="text-[11px] text-slate-500 font-medium uppercase tracking-wide">Sync</div>
                    </motion.div>
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.4 }}
                        className="bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-white/50 text-center shadow-sm hover:scale-105 transition-transform duration-300 hover:border-blue-200 hover:shadow-md"
                    >
                        <div className="text-xl font-extrabold text-slate-800">Simple</div>
                        <div className="text-[11px] text-slate-500 font-medium uppercase tracking-wide">Config</div>
                    </motion.div>
                </div>
            </div>
        </div>
    );
}
