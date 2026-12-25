// OPTIONAL / UNTESTED IN THE BUILD SANDBOX (needs WebGL). Install: npm i three @react-three/fiber @remotion/three
// Drop into templates/remotion-starter/src and register as a scene type, or use inside a custom composition.
import React from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';

export const EnergyCoreR3F: React.FC<{beat?: number}> = ({beat = 0}) => {
  const frame = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const t = frame / fps;
  return (
    <ThreeCanvas width={width} height={height} camera={{position: [0, 1.5, 9], fov: 40}}>
      <color attach="background" args={['#050505']} />
      <ambientLight intensity={0.25} />
      <pointLight position={[0, 0, 0]} color="#FF3030" intensity={40 + beat * 60} distance={20} />
      <directionalLight position={[-4, 6, 4]} intensity={1.2} />
      <mesh rotation={[t * 0.3, t * 0.5, 0]} scale={1 + beat * 0.08}>
        <icosahedronGeometry args={[1.8, 2]} />
        <meshStandardMaterial color="#C9CDD2" metalness={1} roughness={0.25} emissive="#FF3030" emissiveIntensity={0.4 + beat} wireframe={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, t * 0.8]}>
        <torusGeometry args={[3.2, 0.03, 16, 128]} />
        <meshBasicMaterial color={new THREE.Color('#FF3030')} />
      </mesh>
    </ThreeCanvas>
  );
};
