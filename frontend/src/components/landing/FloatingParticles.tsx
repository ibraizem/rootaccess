import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

const COLORS = [
    '#22c55e', // green (accent RA)
    '#3b82f6', // blue
    '#8b5cf6', // purple
    '#06b6d4', // cyan
    '#6366f1', // indigo
    '#10b981', // emerald
];

interface Particle {
    id: number;
    x: number;
    y: number;
    size: number;
    color: string;
    opacity: number;
    duration: number;
    delay: number;
    moveX: number;
    moveY: number;
}

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
}

export default function FloatingParticles() {
    const [particles, setParticles] = useState<Particle[]>([]);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const result: Particle[] = [];
        for (let i = 0; i < 55; i++) {
            const r1 = seededRandom(i * 7 + 1);
            const r2 = seededRandom(i * 7 + 2);
            const r3 = seededRandom(i * 7 + 3);
            const r4 = seededRandom(i * 7 + 4);
            const r5 = seededRandom(i * 7 + 5);
            const r6 = seededRandom(i * 7 + 6);
            const r7 = seededRandom(i * 7 + 7);
            result.push({
                id: i,
                x: r1 * 100,
                y: r2 * 100,
                size: 4 + r3 * 8,
                color: COLORS[Math.floor(r4 * COLORS.length)],
                opacity: 0.08 + r5 * 0.12,
                duration: 18 + r6 * 14,
                delay: r7 * 5,
                moveX: (r1 - 0.5) * 60,
                moveY: (r2 - 0.5) * 60,
            });
        }
        setParticles(result);
        setMounted(true);
    }, []);

    if (!mounted) return null;

    return (
        <div
            className="absolute inset-0 overflow-hidden pointer-events-none"
            style={{ zIndex: 1 }}
            aria-hidden
        >
            {particles.map((p) => (
                <motion.div
                    key={p.id}
                    className="absolute rounded-full"
                    style={{
                        left: `${p.x}%`,
                        top: `${p.y}%`,
                        width: p.size,
                        height: p.size,
                        backgroundColor: p.color,
                        filter: `blur(${p.size > 8 ? 2 : 1}px)`,
                    }}
                    animate={{
                        x: [0, p.moveX, -p.moveX * 0.5, 0],
                        y: [0, p.moveY, -p.moveY * 0.5, 0],
                        opacity: [p.opacity, p.opacity * 1.8, p.opacity * 0.6, p.opacity],
                    }}
                    transition={{
                        duration: p.duration,
                        repeat: Infinity,
                        ease: 'linear',
                        delay: p.delay,
                    }}
                />
            ))}
        </div>
    );
}
