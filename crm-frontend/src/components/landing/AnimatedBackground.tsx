import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';

export default function AnimatedBackground() {
    const isDark = false;
    const prefersReducedMotion = typeof window !== 'undefined'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false;

    if (prefersReducedMotion) {
        return (
            <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none bg-linear-to-b from-blue-300/10 via-transparent to-purple-300/10" />
        );
    }

    const gridColor = isDark ? '#4f46e525' : '#4f46e512';
    const ringColor = isDark ? 'border-blue-500/40' : 'border-blue-300/30';
    const dotColor = isDark ? '#818cf8' : '#6366f1';
    const dotStop = isDark ? '0.8' : '0.5';
    const auroraTop = isDark
        ? 'from-blue-600/40 via-purple-600/30 to-transparent'
        : 'from-blue-300/20 via-purple-300/15 to-transparent';
    const auroraBottom = isDark
        ? 'from-purple-600/40 via-indigo-600/30 to-transparent'
        : 'from-purple-300/20 via-indigo-300/15 to-transparent';
    const waveColor = isDark ? 'via-blue-500/30' : 'via-blue-400/15';
    const scanColor = isDark ? 'rgba(99,102,241,0.08)' : 'rgba(99,102,241,0.03)';
    const lineColor = isDark ? '#818cf8' : '#6366f1';
    const lineWidth = isDark ? '0.15' : '0.1';

    return (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">

            {/* Animated Grid */}
            <div
                className="absolute inset-0 bg-size-[64px_64px] mask-[radial-gradient(ellipse_80%_50%_at_50%_50%,#000_70%,transparent_100%)] animate-grid-flow"
                style={{
                    backgroundImage: `linear-gradient(to right, ${gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridColor} 1px, transparent 1px)`,
                }}
            />

            {/* Floating Particles */}
            {[...Array(20)].map((_, i) => (
                <FloatingParticle key={i} index={i} isDark={isDark} />
            ))}

            {/* Animated Rings */}
            {[...Array(3)].map((_, i) => (
                <motion.div
                    key={`ring-${i}`}
                    className={`absolute rounded-full ${ringColor}`}
                    style={{
                        width: `${200 + i * 80}px`,
                        height: `${200 + i * 80}px`,
                        top: `${20 + i * 10}%`,
                        left: `${10 + i * 15}%`,
                    }}
                    animate={{
                        scale: [1, 1.2, 1],
                        rotate: [0, 180, 360],
                        opacity: [0.2, 0.4, 0.2],
                    }}
                    transition={{
                        duration: 15 + i * 3,
                        repeat: Infinity,
                        ease: 'linear',
                        delay: i * 0.5,
                    }}
                />
            ))}

            {/* Gradient Beams */}
            {[...Array(4)].map((_, i) => {
                const lightBeam = 'via-blue-400/30';
                const darkBeam = 'via-blue-500/60';
                const selectedBeam = isDark ? darkBeam : lightBeam;
                return (
                    <div
                        key={`beam-${i}`}
                        style={{
                            left: `${(i + 1) * 12}%`,
                            animationDelay: `${i * 0.8}s`,
                        }}
                        className={`absolute top-0 w-px h-full bg-linear-to-b from-transparent ${selectedBeam} to-transparent animate-beam-slide`}
                    />
                );
            })}

            {/* Glowing Dots Network - Plus nombreux */}
            <svg className="absolute inset-0 w-full h-full opacity-40" viewBox="0 0 100 100" preserveAspectRatio="none">
                <defs>
                    <radialGradient id="dotGradient" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
                        <stop offset="0%" stopColor={dotColor} stopOpacity={dotStop} />
                        <stop offset="100%" stopColor={dotColor} stopOpacity="0" />
                    </radialGradient>
                </defs>
                {[...Array(15)].map((_, i) => {
                    const cx = 5 + ((i * 3) % 90);
                    const cy = 5 + ((i * 4) % 90);
                    return (
                        <motion.circle
                            key={`dot-${i}`}
                            cx={`${cx}%`}
                            cy={`${cy}%`}
                            r={0.3}
                            fill="url(#dotGradient)"
                            initial={{ opacity: 0.3 }}
                            animate={{
                                opacity: [0.3, 0.8, 0.3],
                                r: [0.3, 0.5, 0.3],
                            }}
                            transition={{
                                duration: 2.5,
                                repeat: Infinity,
                                delay: i * 0.1,
                                ease: 'easeInOut',
                            }}
                        />
                    );
                })}
                {/* Lignes connectant les points */}
                {[...Array(10)].map((_, i) => {
                    const x1 = 5 + ((i * 5) % 90);
                    const y1 = 5 + ((i * 7) % 90);
                    const x2 = 10 + ((i * 5) % 85);
                    const y2 = 10 + ((i * 5) % 85);

                    return (
                        <motion.line
                            key={`line-${i}`}
                            x1={`${x1}%`}
                            y1={`${y1}%`}
                            x2={`${x2}%`}
                            y2={`${y2}%`}
                            stroke={lineColor}
                            strokeWidth={lineWidth}
                            strokeLinecap="round"
                            initial={{ opacity: 0 }}
                            animate={{
                                opacity: [0, 0.3, 0],
                            }}
                            transition={{
                                duration: 3,
                                repeat: Infinity,
                                delay: i * 0.15,
                                ease: 'easeInOut',
                            }}
                        />
                    );
                })}
            </svg>

            {/* Aurora Effect */}
            <div className="absolute inset-0 opacity-60">
                <div className={`absolute top-0 left-0 w-full h-1/2 bg-linear-to-b ${auroraTop} animate-aurora`} />
                <div className={`absolute bottom-0 right-0 w-full h-1/2 bg-linear-to-t ${auroraBottom} animate-aurora-reverse`} />
            </div>

            {/* Floating Geometric Shapes */}
            {[...Array(4)].map((_, i) => (
                <FloatingShape key={`shape-${i}`} index={i} isDark={isDark} />
            ))}

            {/* Wavy Lines */}
            {[...Array(2)].map((_, i) => (
                <motion.div
                    key={`wave-${i}`}
                    className={`absolute w-full h-2 bg-linear-to-r from-transparent ${waveColor} to-transparent`}
                    style={{
                        top: `${30 + i * 20}%`,
                    }}
                    animate={{
                        x: ['-100%', '100%'],
                        opacity: [0, 0.5, 0],
                    }}
                    transition={{
                        duration: 8 + i * 2,
                        repeat: Infinity,
                        delay: i * 1.5,
                        ease: 'linear',
                    }}
                />
            ))}

            {/* Scan Lines */}
            <div
                className="absolute inset-0 bg-size-[100%_4px] animate-scan-lines pointer-events-none"
                style={{
                    backgroundImage: `linear-gradient(to bottom, transparent 0%, ${scanColor} 50%, transparent 100%)`,
                }}
            />
        </div>
    );
}

function FloatingParticle({ index: _index, isDark }: { index: number; isDark: boolean }) {
    const [config, setConfig] = useState({
        size: 0,
        duration: 0,
        delay: 0,
        initialX: 0,
        initialY: 0,
        color: 'bg-blue-400/30',
        moveX: 0,
        moveY: 0,
        opacity: 0.3,
    });
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const lightColors = ['bg-blue-400/30', 'bg-indigo-400/30', 'bg-purple-400/30', 'bg-cyan-400/30'];
        const darkColors = ['bg-blue-500/60', 'bg-indigo-500/60', 'bg-purple-500/60', 'bg-cyan-500/60'];
        const colors = isDark ? darkColors : lightColors;

        setConfig({
            size: Math.random() * 4 + 2,
            duration: Math.random() * 15 + 10,
            delay: Math.random() * 5,
            initialX: Math.random() * 100,
            initialY: Math.random() * 100,
            color: colors[Math.floor(Math.random() * colors.length)],
            moveX: Math.random() * 100 - 50,
            moveY: Math.random() * 100 - 50,
            opacity: Math.random() * 0.5 + 0.1,
        });
        setMounted(true);
    }, [isDark]);

    if (!mounted) return null;

    return (
        <motion.div
            className={`absolute rounded-full ${config.color} shadow-lg`}
            style={{
                left: `${config.initialX}%`,
                top: `${config.initialY}%`,
                width: `${config.size}px`,
                height: `${config.size}px`,
                opacity: config.opacity,
                zIndex: 1,
            }}
            animate={{
                x: [0, config.moveX, 0],
                y: [0, config.moveY, 0],
                opacity: [config.opacity, config.opacity * 1.5, config.opacity],
                scale: [1, 1.5, 1],
            }}
            transition={{
                duration: config.duration,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
                delay: config.delay,
            }}
        />
    );
}

function FloatingShape({ index, isDark }: { index: number; isDark: boolean }) {
    const [config, setConfig] = useState({
        size: 0,
        duration: 0,
        initialX: 0,
        initialY: 0,
        moveX: 0,
        moveY: 0,
    });
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setConfig({
            size: 30 + Math.random() * 40,
            duration: 15 + Math.random() * 10,
            initialX: Math.random() * 80 + 10,
            initialY: Math.random() * 80 + 10,
            moveX: Math.random() * 100 - 50,
            moveY: Math.random() * 100 - 50,
        });
        setMounted(true);
    }, []);

    if (!mounted) return null;

    const shapes = ['square', 'triangle', 'hexagon'];
    const shape = shapes[index % shapes.length];

    const borderColor = isDark ? 'rgba(96, 165, 250, 0.5)' : 'rgba(96, 165, 250, 0.3)';
    const borderWidth = isDark ? '2px' : '1.5px';
    const borderClass = isDark ? 'border-2 border-blue-500/40' : 'border border-blue-300/30';

    return (
        <motion.div
            className="absolute"
            style={{
                left: `${config.initialX}%`,
                top: `${config.initialY}%`,
            }}
            animate={{
                rotate: [0, 360],
                x: [0, config.moveX, 0],
                y: [0, config.moveY, 0],
                opacity: [0.1, 0.3, 0.1],
            }}
            transition={{
                duration: config.duration,
                repeat: Infinity,
                ease: 'linear',
                delay: index * 0.5,
            }}
        >
            {shape === 'square' && (
                <div
                    className={borderClass}
                    style={{ width: config.size, height: config.size }}
                />
            )}
            {shape === 'triangle' && (
                <div
                    className="border-l-transparent border-r-transparent"
                    style={{
                        width: 0,
                        height: 0,
                        borderLeft: `${config.size / 2}px solid transparent`,
                        borderRight: `${config.size / 2}px solid transparent`,
                        borderBottom: `${config.size}px solid ${borderColor}`,
                    }}
                />
            )}
            {shape === 'hexagon' && (
                <svg width={config.size} height={config.size} viewBox="0 0 100 100">
                    <polygon
                        points="50 0, 100 25, 100 75, 50 100, 0 75, 0 25"
                        fill="none"
                        stroke={borderColor}
                        strokeWidth={borderWidth}
                    />
                </svg>
            )}
        </motion.div>
    );
}
