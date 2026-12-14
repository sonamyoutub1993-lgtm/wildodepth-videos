import React from 'react';
import { Composition, useCurrentFrame, Audio, staticFile } from 'remotion';
import { ThreeCanvas } from '@remotion/three';

const JellyfishScene: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const pulse = Math.sin(t * 3.5);
  const scaleXZ = 1 + pulse * 0.14;
  const scaleY = 1 - pulse * 0.16;

  return (
    <>
      <color attach="background" args={['#03132b']} />
      <ambientLight intensity={1.2} color="#2255aa" />
      <pointLight position={[3, 5, 6]} intensity={3} color="#00ffff" />
      <pointLight position={[-3, -2, 4]} intensity={2} color="#ff44cc" />

      <group
        position={[0, Math.sin(t * 1.8) * 0.6 + (t * 0.2 - 0.5), 0]}
        rotation={[0, t * 0.5, Math.sin(t * 1.2) * 0.12]}
        scale={[scaleXZ, scaleY, scaleXZ]}
      >
        {/* Jellyfish Dome */}
        <mesh>
          <sphereGeometry args={[1.6, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color="#00ffff" emissive="#0088ff" emissiveIntensity={0.8} roughness={0.2} />
        </mesh>

        {/* Inner Glowing Core */}
        <mesh position={[0, 0.35, 0]}>
          <sphereGeometry args={[0.8, 24, 24]} />
          <meshBasicMaterial color="#ff44cc" />
        </mesh>

        {/* 10 Flowing Tentacles */}
        {Array.from({ length: 10 }).map((_, i) => {
          const angle = (i / 10) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 1.0, -1.8, Math.sin(angle) * 1.0]}
              rotation={[0, 0, Math.sin(t * 3 + i * 0.6) * 0.2]}
            >
              <cylinderGeometry args={[0.06, 0.015, 3.6, 10]} />
              <meshBasicMaterial color="#33ffff" />
            </mesh>
          );
        })}
      </group>
    </>
  );
};

const MainVideo: React.FC = () => (
  <div style={{ width: 1080, height: 1920, backgroundColor: '#03132b' }}>
    <Audio src={staticFile('voice.wav')} />
    <ThreeCanvas width={1080} height={1920} camera={{ position: [0, 0, 8.5], fov: 55 }}>
      <JellyfishScene />
    </ThreeCanvas>
  </div>
);

export const VideoRoot: React.FC = () => (
  <Composition
    id="Wildodepth3D"
    component={MainVideo}
    durationInFrames={210}
    fps={30}
    width={1080}
    height={1920}
  />
);
