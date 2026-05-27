import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

console.log('VRMViewer component loaded');

interface VRMViewerProps {
  vrmUrl: string;
  onLoad?: (vrm: VRM) => void;
  bgColor?: string;
}

const Model = ({ url, onLoad }: { url: string; onLoad?: (vrm: VRM) => void }) => {
  const vrmRef = useRef<VRM | null>(null);
  const { scene } = useThree();

  useEffect(() => {
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    loader.load(
      url,
      (gltf) => {
        const vrm = gltf.userData.vrm as VRM;
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.removeUnnecessaryJoints(gltf.scene);

        // Rotate model to face camera
        vrm.scene.rotation.y = Math.PI;
        
        // Optimize Spring Bones for performance
        if (vrm.springBoneManager) {
          vrm.springBoneManager.jointLevel = 0;
        }
        
        vrmRef.current = vrm;
        scene.add(vrm.scene);

        if (onLoad) onLoad(vrm);
      },
      undefined,
      (error) => console.error('Error loading VRM:', error)
    );

    return () => {
      if (vrmRef.current) {
        scene.remove(vrmRef.current.scene);
        vrmRef.current.dispose();
      }
    };
  }, [url, scene, onLoad]);

  useFrame((state, delta) => {
    if (vrmRef.current) {
      vrmRef.current.update(delta);
    }
  });

  return null;
};

const VRMViewer: React.FC<VRMViewerProps> = ({ vrmUrl, onLoad, bgColor = '#202020' }) => {
  return (
    <div style={{ width: '100%', height: '100vh', background: bgColor }}>
      <Canvas shadows>
        <PerspectiveCamera makeDefault position={[0, 1.0, 4.0]} />
        <OrbitControls target={[0, 1.0, 0]} enableDamping dampingFactor={0.05} />
        <ambientLight intensity={1.5} />
        <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} intensity={2} />
        <pointLight position={[-10, -10, -10]} intensity={1} />
        <Environment preset="city" />
        <Model url={vrmUrl} onLoad={onLoad} />
        {bgColor !== '#00ff00' && <gridHelper args={[10, 10]} />}
      </Canvas>
    </div>
  );
};

export default VRMViewer;
