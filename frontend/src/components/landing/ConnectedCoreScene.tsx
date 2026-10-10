/**
 * ConnectedCoreScene — scène R3F du hero "Le Noyau Connecté" (v2 voluminous).
 *
 * v1 → v2 (2026-05-17) : refonte complète du rendu après feedback "tout est plat".
 *   - Ajout Environment HDR (preset 'city') → vraie réflexion chrome + verre réfractif.
 *   - MeshPhysicalMaterial (transmission, clearcoat, iridescence) sur le cube MCP.
 *   - Sphères en chrome reflective (envMapIntensity), halo sprite procédural au hover.
 *   - Flux lumineux épais (lineWidth 3) + data packets (petites spheres) qui voyagent
 *     du cube vers chaque sphère le long d'une courbe Bezier.
 *   - Hit-area limité à un cube invisible autour du MCP (1.6 unités) pour un hover
 *     intentionnel, pas un trigger plein-écran.
 *   - Hover : cube vire bleu électrique + iridescence + scale up + flux apparaissent +
 *     packets démarrent + sphères s'allument cascadées + halos colorés s'ouvrent.
 */

import { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Environment, Float, Html, Line } from '@react-three/drei';
import * as THREE from 'three';

/* ─── APIs orbitales (MCP = cube central, NON listé ici) ──────────────── */
export interface ApiNode {
    slug: string;
    label: string;
    endpoint: string;
    color: string;
}

/* Palette RootAccess : SOTA Green #22c55e + Electric Blue #3b82f6.
   Nuances vert→émeraude→cyan→bleu pour garder la cohérence brand. */
const APIS: ApiNode[] = [
    { slug: 'answer',     label: 'Answer',     endpoint: '/v1/answer',     color: '#22c55e' },
    { slug: 'search',     label: 'Search',     endpoint: '/v1/search',     color: '#3b82f6' },
    { slug: 'scrape',     label: 'Scrape',     endpoint: '/v1/scrape',     color: '#4ade80' },
    { slug: 'crawl',      label: 'Crawl',      endpoint: '/v1/crawl',      color: '#60a5fa' },
    { slug: 'map',        label: 'Sitemap',    endpoint: '/v1/map',        color: '#10b981' },
    { slug: 'maps',       label: 'Maps',       endpoint: '/v1/maps',       color: '#0ea5e9' },
    { slug: 'documents',  label: 'Documents',  endpoint: '/v1/documents',  color: '#34d399' },
    { slug: 'transcript', label: 'YouTube',    endpoint: '/v1/transcript', color: '#06b6d4' },
    { slug: 'translate',  label: 'Translate',  endpoint: '/v1/translate',  color: '#16a34a' },
    { slug: 'mcp',        label: 'MCP',        endpoint: '/v1/mcp',        color: '#2563eb' },
    { slug: 'rephrase',   label: 'Rephrase',   endpoint: '/v1/rephrase',   color: '#86efac' },
    { slug: 'route',      label: 'Router',     endpoint: '/v1/route',      color: '#38bdf8' },
    { slug: 'embed',      label: 'Embeddings', endpoint: '/v1/embed',      color: '#6366f1' },
    { slug: 'brand',      label: 'Brand',      endpoint: '/v1/brand',      color: '#ec4899' },
    { slug: 'diff',       label: 'Diff',       endpoint: '/v1/diff',       color: '#f43f5e' },
    { slug: 'batch',      label: 'Batch',      endpoint: '/v1/batch',      color: '#eab308' },
    { slug: 'monitor',    label: 'Monitor',    endpoint: '/v1/monitor',    color: '#0ea5e9' },
];

const ORBIT_RADIUS = 2.75;

/* Fibonacci distribution → sphères équiréparties sur la sphère orbitale */
function fibSpherePoint(i: number, n: number, r: number): THREE.Vector3 {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / n);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    return new THREE.Vector3(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta),
        r * Math.cos(phi),
    );
}

const ORBIT_POSITIONS: THREE.Vector3[] = APIS.map((_, i) =>
    fibSpherePoint(i, APIS.length, ORBIT_RADIUS),
);

/* ─── Texture procédurale pour halo radial (CanvasTexture in-memory) ──── */
function useGlowTexture(): THREE.Texture {
    return useMemo(() => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d')!;
        const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        grad.addColorStop(0,    'rgba(255,255,255,1)');
        grad.addColorStop(0.25, 'rgba(255,255,255,0.6)');
        grad.addColorStop(0.55, 'rgba(255,255,255,0.15)');
        grad.addColorStop(1,    'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        const tex = new THREE.CanvasTexture(canvas);
        tex.needsUpdate = true;
        return tex;
    }, []);
}

/* ─── McpCube : verre physique iridescent, pulse cardiaque ─────────────── */
function McpCube({ activated }: { activated: boolean }) {
    const groupRef    = useRef<THREE.Group>(null);
    const meshRef     = useRef<THREE.Mesh>(null);
    const materialRef = useRef<THREE.MeshPhysicalMaterial>(null);
    const coreRef     = useRef<THREE.Mesh>(null);
    const haloRef     = useRef<THREE.Sprite>(null);
    const ringRef     = useRef<THREE.Mesh>(null);
    const glowTex     = useGlowTexture();
    const elapsedRef  = useRef(0);

    useFrame((_state, delta) => {
        elapsedRef.current += delta;
        const t = elapsedRef.current;
        // Rotation prononcée sur 2 axes pour rendre la cubique-ité évidente
        if (groupRef.current) {
            const speed = activated ? 0.5 : 0.35;
            groupRef.current.rotation.y += delta * speed;
            groupRef.current.rotation.x += delta * speed * 0.45;
            groupRef.current.rotation.z = Math.sin(t * 0.25) * 0.08;
        }
        // Battement cardiaque double-beat (période 1.1s)
        const cyclePos = t % 1.1;
        const b1 = Math.exp(-Math.pow((cyclePos - 0.05) / 0.07, 2));
        const b2 = Math.exp(-Math.pow((cyclePos - 0.28) / 0.06, 2)) * 0.7;
        const beatStrength = b1 + b2;
        const scaleBase = activated ? 1.08 : 1.0;
        const pulse = scaleBase + 0.05 * beatStrength;
        if (meshRef.current) meshRef.current.scale.setScalar(pulse);

        // Material lerp (color, emissive, transmission, iridescence)
        if (materialRef.current) {
            const mat = materialRef.current;
            const targetColor = activated ? new THREE.Color('#86efac') : new THREE.Color('#22c55e');
            mat.color.lerp(targetColor, delta * 4);
            const targetEmi = activated ? new THREE.Color('#166534') : new THREE.Color('#000000');
            mat.emissive.lerp(targetEmi, delta * 4);
            mat.emissiveIntensity = THREE.MathUtils.lerp(
                mat.emissiveIntensity,
                activated ? 0.85 : 0.0,
                delta * 5,
            );
            mat.iridescence = THREE.MathUtils.lerp(
                mat.iridescence,
                activated ? 1 : 0.35,
                delta * 4,
            );
            mat.roughness = THREE.MathUtils.lerp(
                mat.roughness,
                activated ? 0.05 : 0.18,
                delta * 4,
            );
        }

        // Core lumineux interne
        if (coreRef.current) {
            const coreMat = coreRef.current.material as THREE.MeshStandardMaterial;
            const targetCore = activated ? new THREE.Color('#4ade80') : new THREE.Color('#22c55e');
            coreMat.color.lerp(targetCore, delta * 4);
            coreMat.emissive.lerp(targetCore, delta * 4);
            const baseInt = activated ? 4.0 : 2.5;
            coreMat.emissiveIntensity = baseInt + 1.5 * beatStrength;
        }

        // Halo sprite externe
        if (haloRef.current) {
            const haloMat = haloRef.current.material as THREE.SpriteMaterial;
            const targetCol = activated ? new THREE.Color('#4ade80') : new THREE.Color('#22c55e');
            haloMat.color.lerp(targetCol, delta * 4);
            const targetOp = (activated ? 0.55 : 0.32) + 0.18 * beatStrength;
            haloMat.opacity = THREE.MathUtils.lerp(haloMat.opacity, targetOp, delta * 5);
            const haloScale = (activated ? 3.6 : 2.8) + 0.35 * beatStrength;
            haloRef.current.scale.setScalar(haloScale);
        }

        // Ring orbital (visible au hover)
        if (ringRef.current) {
            const ringMat = ringRef.current.material as THREE.MeshBasicMaterial;
            ringMat.opacity = THREE.MathUtils.lerp(
                ringMat.opacity,
                activated ? 0.35 : 0,
                delta * 4,
            );
            ringRef.current.rotation.z += delta * 0.2;
        }
    });

    return (
        <group ref={groupRef}>
            {/* Halo radial sprite (toujours visible, plus intense au hover) */}
            <sprite ref={haloRef} scale={2.8}>
                <spriteMaterial
                    map={glowTex}
                    color="#22c55e"
                    transparent
                    opacity={0.32}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                    toneMapped={false}
                />
            </sprite>

            {/* Ring orbital plat (révélé au hover, indique "connecté") */}
            <mesh ref={ringRef} rotation={[Math.PI / 2.2, 0, 0]}>
                <ringGeometry args={[1.45, 1.55, 64]} />
                <meshBasicMaterial
                    color="#22c55e"
                    transparent
                    opacity={0}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>

            {/* Cube de verre physique iridescent (taille réduite 1.05 → 0.85) */}
            <mesh ref={meshRef}>
                <boxGeometry args={[0.85, 0.85, 0.85]} />
                <meshPhysicalMaterial
                    ref={materialRef}
                    color="#22c55e"
                    transmission={0.88}
                    thickness={0.78}
                    roughness={0.14}
                    ior={1.52}
                    clearcoat={1}
                    clearcoatRoughness={0.04}
                    iridescence={0.45}
                    iridescenceIOR={1.3}
                    specularIntensity={1}
                    envMapIntensity={1.35}
                    emissive="#000000"
                    emissiveIntensity={0}
                />
            </mesh>

            {/* Core lumineux interne (rétroéclairage du cube) */}
            <mesh ref={coreRef}>
                <icosahedronGeometry args={[0.24, 1]} />
                <meshStandardMaterial
                    color="#22c55e"
                    emissive="#22c55e"
                    emissiveIntensity={2.5}
                    metalness={0.2}
                    roughness={0.4}
                    toneMapped={false}
                />
            </mesh>

            {/* Wireframe edges très visibles pour souligner les arêtes du cube */}
            <lineSegments>
                <edgesGeometry args={[new THREE.BoxGeometry(0.85, 0.85, 0.85)]} />
                <lineBasicMaterial
                    color="#4ade80"
                    transparent
                    opacity={0.85}
                    toneMapped={false}
                />
            </lineSegments>
        </group>
    );
}

/* ─── ApiSphere : chrome reflective + halo coloré au hover ─────────────── */
function ApiSphere({
    api,
    basePos,
    activated,
    delayMs,
    glowTex,
}: {
    api: ApiNode;
    basePos: THREE.Vector3;
    activated: boolean;
    delayMs: number;
    glowTex: THREE.Texture;
}) {
    const groupRef = useRef<THREE.Group>(null);
    const meshRef  = useRef<THREE.Mesh>(null);
    const haloRef  = useRef<THREE.Sprite>(null);
    const activationT = useRef(0);
    const elapsedRef  = useRef(0);

    useFrame((_state, delta) => {
        elapsedRef.current += delta;
        const t = elapsedRef.current;
        // Wobble orbital subtil
        if (groupRef.current) {
            const wobble = 0.08;
            const phase = api.slug.charCodeAt(0) * 0.7;
            groupRef.current.position.set(
                basePos.x + Math.sin(t * 0.5 + phase) * wobble,
                basePos.y + Math.cos(t * 0.6 + phase) * wobble,
                basePos.z + Math.sin(t * 0.4 + phase) * wobble,
            );
        }
        // Cascade activation
        const targetWithDelay = activated && t * 1000 < delayMs ? 0 : (activated ? 1 : 0);
        const speed = activated ? 5 : 7;
        activationT.current = THREE.MathUtils.lerp(activationT.current, targetWithDelay, delta * speed);
        const a = activationT.current;

        if (meshRef.current) {
            const mat = meshRef.current.material as THREE.MeshStandardMaterial;
            const baseCol = new THREE.Color('#9ca3af');
            const hotCol  = new THREE.Color(api.color);
            mat.color.copy(baseCol).lerp(hotCol, a);
            mat.emissive.copy(hotCol);
            mat.emissiveIntensity = a * 2.4;
            mat.roughness = THREE.MathUtils.lerp(0.32, 0.12, a);
            const scale = 1 + a * 0.35;
            meshRef.current.scale.setScalar(scale);
        }

        if (haloRef.current) {
            const haloMat = haloRef.current.material as THREE.SpriteMaterial;
            haloMat.opacity = a * 0.65;
            const haloScale = a * 1.4;
            haloRef.current.scale.setScalar(haloScale);
        }
    });

    return (
        <group ref={groupRef} position={basePos}>
            <Float speed={1.4} rotationIntensity={0.5} floatIntensity={0.25}>
                {/* Halo sprite coloré (révélé au hover) */}
                <sprite ref={haloRef} scale={0}>
                    <spriteMaterial
                        map={glowTex}
                        color={api.color}
                        transparent
                        opacity={0}
                        depthWrite={false}
                        blending={THREE.AdditiveBlending}
                        toneMapped={false}
                    />
                </sprite>

                {/* Sphère chrome reflective */}
                <mesh ref={meshRef}>
                    <sphereGeometry args={[0.22, 48, 48]} />
                    <meshStandardMaterial
                        color="#9ca3af"
                        metalness={1}
                        roughness={0.32}
                        emissive={api.color}
                        emissiveIntensity={0}
                        envMapIntensity={1.4}
                        toneMapped={false}
                    />
                </mesh>
            </Float>

            {/* Label HTML révélé au hover */}
            <Html
                center
                position={[0, 0.5, 0]}
                style={{
                    pointerEvents: 'none',
                    opacity: activated ? 1 : 0,
                    transform: `translateY(${activated ? '0' : '8px'})`,
                    transition: `opacity 280ms ease ${delayMs + 80}ms, transform 280ms ease ${delayMs + 80}ms`,
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: api.color,
                    background: 'rgba(8, 8, 12, 0.92)',
                    border: `1px solid ${api.color}`,
                    borderRadius: '4px',
                    padding: '3px 8px',
                    whiteSpace: 'nowrap',
                    boxShadow: `0 0 14px ${api.color}66, inset 0 0 6px ${api.color}30`,
                    userSelect: 'none',
                }}
            >
                {api.label}
            </Html>
        </group>
    );
}

/* ─── FluxLine : ligne courbée + data packet qui voyage en boucle ───── */
function FluxLine({
    target,
    activated,
    color,
    delayMs,
    speed,
}: {
    target: THREE.Vector3;
    activated: boolean;
    color: string;
    delayMs: number;
    speed: number;
}) {
    const groupRef = useRef<THREE.Group>(null);
    const packetRef = useRef<THREE.Mesh>(null);
    const packetTrailRef = useRef<THREE.Mesh>(null);
    const opacityRef  = useRef(0);
    const elapsedRef  = useRef(0);

    const curve = useMemo(() => {
        const start = new THREE.Vector3(0, 0, 0);
        const end   = target.clone();
        const mid   = start.clone().lerp(end, 0.5);
        const normal = mid.clone().normalize().multiplyScalar(0.45);
        mid.add(normal);
        return new THREE.QuadraticBezierCurve3(start, mid, end);
    }, [target]);

    const points = useMemo(() => curve.getPoints(32), [curve]);

    useFrame((_state, delta) => {
        elapsedRef.current += delta;
        const t = elapsedRef.current;
        // Opacity lerp
        const targetOp = activated && t * 1000 > delayMs ? 1 : 0;
        opacityRef.current = THREE.MathUtils.lerp(opacityRef.current, targetOp, delta * 5);

        // Update line opacity (drei Line wraps Line2; we walk children)
        if (groupRef.current) {
            for (const child of groupRef.current.children) {
                const mesh = child as THREE.Object3D & { material?: THREE.Material & { opacity?: number } };
                if (mesh.material && 'opacity' in mesh.material) {
                    (mesh.material as { opacity: number }).opacity = opacityRef.current;
                }
            }
        }

        // Data packet : voyage du centre vers la sphère en boucle
        if (packetRef.current && opacityRef.current > 0.02) {
            const packetT = ((t * speed + delayMs / 1000) % 1.2) / 1.2; // 1.2s cycle
            if (packetT < 1) {
                const pos = curve.getPointAt(packetT);
                packetRef.current.position.copy(pos);
                packetRef.current.visible = true;
                const mat = packetRef.current.material as THREE.MeshBasicMaterial;
                mat.opacity = opacityRef.current;
                // Trail derrière
                if (packetTrailRef.current && packetT > 0.06) {
                    const trailPos = curve.getPointAt(packetT - 0.06);
                    packetTrailRef.current.position.copy(trailPos);
                    packetTrailRef.current.visible = true;
                    const trailMat = packetTrailRef.current.material as THREE.MeshBasicMaterial;
                    trailMat.opacity = opacityRef.current * 0.5;
                }
            } else {
                packetRef.current.visible = false;
                if (packetTrailRef.current) packetTrailRef.current.visible = false;
            }
        } else if (packetRef.current) {
            packetRef.current.visible = false;
            if (packetTrailRef.current) packetTrailRef.current.visible = false;
        }
    });

    return (
        <group ref={groupRef}>
            <Line
                points={points}
                color={color}
                lineWidth={2.5}
                transparent
                opacity={0}
                toneMapped={false}
            />
            {/* Data packet (sphère lumineuse qui voyage) */}
            <mesh ref={packetRef} visible={false}>
                <sphereGeometry args={[0.07, 16, 16]} />
                <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={0}
                    toneMapped={false}
                />
            </mesh>
            {/* Trail packet (plus petit, derrière) */}
            <mesh ref={packetTrailRef} visible={false}>
                <sphereGeometry args={[0.04, 12, 12]} />
                <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={0}
                    toneMapped={false}
                />
            </mesh>
        </group>
    );
}

/* ─── Rotation orbite globale (lente, ralentie au hover) ─────────────── */
function OrbitGroup({ activated }: { activated: boolean }) {
    const ref = useRef<THREE.Group>(null);
    const glowTex = useGlowTexture();

    useFrame((_state, delta) => {
        if (ref.current) {
            const speed = activated ? 0.04 : 0.11;
            ref.current.rotation.y += delta * speed;
        }
    });

    return (
        <group ref={ref}>
            {APIS.map((api, i) => (
                <ApiSphere
                    key={api.slug}
                    api={api}
                    basePos={ORBIT_POSITIONS[i]}
                    activated={activated}
                    delayMs={i * 40}
                    glowTex={glowTex}
                />
            ))}
            {APIS.map((api, i) => (
                <FluxLine
                    key={`flux-${api.slug}`}
                    target={ORBIT_POSITIONS[i]}
                    activated={activated}
                    color={api.color}
                    delayMs={i * 40 + 60}
                    speed={0.55 + (i % 4) * 0.12}
                />
            ))}
        </group>
    );
}

/* ─── Hit area : juste autour du cube (pas pleine viewport) ─────────── */
function HoverHitArea({
    onEnter,
    onLeave,
}: {
    onEnter: (e: ThreeEvent<PointerEvent>) => void;
    onLeave: (e: ThreeEvent<PointerEvent>) => void;
}) {
    return (
        <mesh onPointerEnter={onEnter} onPointerLeave={onLeave}>
            <sphereGeometry args={[1.6, 16, 16]} />
            <meshBasicMaterial visible={false} transparent opacity={0} />
        </mesh>
    );
}

/* ─── Composant exporté ────────────────────────────────────────────────── */
export interface ConnectedCoreSceneProps {
    activated: boolean;
    onPointerEnter?: (e: ThreeEvent<PointerEvent>) => void;
    onPointerLeave?: (e: ThreeEvent<PointerEvent>) => void;
}

export function ConnectedCoreScene({
    activated,
    onPointerEnter,
    onPointerLeave,
}: ConnectedCoreSceneProps) {
    return (
        <Canvas
            dpr={[1, 2]}
            camera={{ position: [0, 0.3, 5.8], fov: 40 }}
            gl={{
                antialias: true,
                alpha: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.1,
            }}
            style={{ width: '100%', height: '100%', background: 'transparent' }}
        >
            {/* Lighting de base (l'environment HDR fait le gros du job) */}
            <ambientLight intensity={0.25} />
            <directionalLight position={[5, 6, 5]} intensity={0.9} color="#ffffff" />
            <pointLight
                position={[0, 0, 0]}
                intensity={activated ? 2.4 : 1.0}
                color={activated ? '#4ade80' : '#22c55e'}
                distance={5.5}
            />
            <pointLight
                position={[-4, -2, -3]}
                intensity={0.55}
                color="#166534"
            />

            <Suspense fallback={null}>
                {/* HDR studio embarqué localement (/public/hdr/) — pas de CDN ext. */}
                <Environment
                    files="/hdr/studio_small_07_1k.hdr"
                    background={false}
                    environmentIntensity={1.1}
                />

                {/* Tout le contenu translaté en X+ (cube décalé à droite) et Y+ (cube remonté) */}
                <group position={[1.85, 1.0, 0]}>
                    <OrbitGroup activated={activated} />
                    <McpCube activated={activated} />

                    {/* Label "MCP" HTML (drei) — billboard auto, toujours face caméra */}
                    <Html
                        center
                        position={[0, 0, 0]}
                        distanceFactor={5}
                        zIndexRange={[20, 0]}
                        style={{
                            pointerEvents: 'none',
                            userSelect: 'none',
                            textAlign: 'center',
                        }}
                    >
                        <div
                            style={{
                                fontFamily: "'JetBrains Mono', monospace",
                                fontWeight: 800,
                                fontSize: '28px',
                                letterSpacing: '0.12em',
                                color: activated ? '#4ade80' : '#22c55e',
                                textShadow: activated
                                    ? '0 0 12px rgba(74, 222, 128, 0.9), 0 0 24px rgba(34, 197, 94, 0.6), 0 1px 2px rgba(0,0,0,0.8)'
                                    : '0 0 10px rgba(34, 197, 94, 0.85), 0 0 22px rgba(34, 197, 94, 0.5), 0 1px 2px rgba(0,0,0,0.8)',
                                transition: 'color 400ms ease, text-shadow 400ms ease',
                                lineHeight: 1,
                            }}
                        >
                            MCP
                        </div>
                        <div
                            style={{
                                fontFamily: "'JetBrains Mono', monospace",
                                fontWeight: 700,
                                fontSize: '9px',
                                letterSpacing: '0.32em',
                                color: activated ? '#4ade80' : '#22c55e',
                                textShadow: activated
                                    ? '0 0 8px rgba(74, 222, 128, 0.7), 0 1px 3px rgba(0,0,0,0.9)'
                                    : '0 0 8px rgba(34, 197, 94, 0.7), 0 1px 3px rgba(0,0,0,0.9)',
                                marginTop: '4px',
                                transition: 'color 400ms ease, text-shadow 400ms ease',
                            }}
                        >
                            SERVER · FREE
                        </div>
                    </Html>

                    {/* Hit area : à l'intérieur du group pour suivre le décalage */}
                    {(onPointerEnter || onPointerLeave) && (
                        <HoverHitArea
                            onEnter={onPointerEnter ?? (() => {})}
                            onLeave={onPointerLeave ?? (() => {})}
                        />
                    )}
                </group>
            </Suspense>
        </Canvas>
    );
}

export default ConnectedCoreScene;
