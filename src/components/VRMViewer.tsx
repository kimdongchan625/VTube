import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import LandmarkSkeleton from './LandmarkSkeleton';

const CameraBackground = () => {
  const { scene } = useThree();
  const video = document.getElementById('input-video') as HTMLVideoElement;

  const texture = useMemo(() => {
    if (!video) return null;
    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [video]);

  if (!texture) return null;

  return (
    <mesh position={[0, 1, -2]} scale={[6, 4.5, 1]}>
      <planeGeometry />
      <meshBasicMaterial map={texture} side={THREE.DoubleSide} />
    </mesh>
  );
};

console.log('VRMViewer component loaded');

interface VRMViewerProps {
  vrmUrl: string;
  onLoad?: (vrm: VRM) => void;
  bgColor?: string;
  mode?: 'vrm' | 'wooden' | 'bone';
  poseLandmarks?: any;
}

const Model = ({ url, onLoad, visible }: { url: string; onLoad?: (vrm: VRM) => void; visible: boolean }) => {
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

        vrm.scene.rotation.y = Math.PI;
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
        VRMUtils.deepDispose(vrmRef.current.scene);
      }
    };
  }, [url, scene, onLoad]);

  // Update visibility and keep animating even when hidden
  useEffect(() => {
    if (vrmRef.current) {
        vrmRef.current.scene.visible = visible;
    }
  }, [visible]);

  useFrame((state, delta) => {
    if (vrmRef.current) {
      vrmRef.current.update(delta);
    }
  });

  return null;
};

const VRMViewer: React.FC<VRMViewerProps> = ({ vrmUrl, onLoad, bgColor = '#202020', mode = 'vrm', poseLandmarks }) => {
  return (
    <div style={{ width: '100%', height: '100vh', background: bgColor }}>
      <Canvas shadows>
        <PerspectiveCamera makeDefault position={[0, 1.3, 3.0]} />
        <OrbitControls target={[0, 1.1, 0]} enableDamping dampingFactor={0.05} />
        <ambientLight intensity={1.5} />
        <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} intensity={2} />
        <pointLight position={[-10, -10, -10]} intensity={1} />
        <Environment preset="city" />
        
        {/* Always keep Model loaded but toggle visibility */}
        <Model url={vrmUrl} onLoad={onLoad} visible={mode === 'vrm'} />
        
        {/* Show Skeleton only when not in VRM mode */}
        {mode !== 'vrm' && (
            <LandmarkSkeleton landmarks={poseLandmarks} mode={mode as any} />
        )}

        {bgColor !== '#00ff00' && <gridHelper args={[10, 10]} />}
      </Canvas>
    </div>
  );
};

export default VRMViewer;
