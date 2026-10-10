import { motion } from 'framer-motion';

export default function FloatingOrbs() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      <motion.div
        className="absolute w-[600px] h-[600px] rounded-full bg-violet-500/8 blur-[120px]"
        animate={{ x: [0, 80, -40, 0], y: [0, -60, 40, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
        style={{ top: '-10%', left: '10%' }}
      />
      <motion.div
        className="absolute w-[500px] h-[500px] rounded-full bg-cyan-500/8 blur-[100px]"
        animate={{ x: [0, -60, 80, 0], y: [0, 50, -30, 0] }}
        transition={{ duration: 25, repeat: Infinity, ease: 'linear' }}
        style={{ top: '20%', right: '5%' }}
      />
      <motion.div
        className="absolute w-[400px] h-[400px] rounded-full bg-pink-500/6 blur-[90px]"
        animate={{ x: [0, 40, -60, 0], y: [0, -40, 60, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
        style={{ bottom: '10%', left: '30%' }}
      />
    </div>
  );
}
