import React, { useMemo } from 'react';
import * as THREE from 'three';

interface LandmarkSkeletonProps {
  landmarks: any;
  mode?: 'wooden' | 'bone';
}

// Fixed Bone component with adjustable thickness and color
const Bone = ({ p1, p2, thickness = 0.04, color = "#8B4513" }: { p1: THREE.Vector3, p2: THREE.Vector3, thickness?: number, color?: string }) => {
    const distance = p1.distanceTo(p2);
    if (distance < 0.01) return null;

    const midpoint = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const direction = new THREE.Vector3().subVectors(p2, p1).normalize();
    const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    
    const matrix = new THREE.Matrix4();
    matrix.compose(midpoint, quaternion, new THREE.Vector3(1, 1, 1));

    return (
        <mesh matrix={matrix} matrixAutoUpdate={false}>
            <cylinderGeometry args={[thickness, thickness, distance, 8]} />
            <meshStandardMaterial color={color} roughness={0.8} />
        </mesh>
    );
};

const LandmarkSkeleton: React.FC<LandmarkSkeletonProps> = ({ landmarks, mode = 'wooden' }) => {
  const points = useMemo(() => {
    if (!landmarks || landmarks.length === 0) return [];
    
    // Scale factor to match VRM model size
    return landmarks.map((pt: any) => {
        return new THREE.Vector3(
            (0.5 - pt.x) * 1.5,
            (1.0 - pt.y) * 1.5 - 0.5,
            -pt.z * 1.5
        );
    });
  }, [landmarks]);

  // Style Settings
  const isBone = mode === 'bone';
  const mainColor = isBone ? "#d3d3d3" : "#8B4513"; // Grey vs Brown
  const jointColor = isBone ? "#ffffff" : "#A0522D"; // White vs Light Brown
  const torsoThickness = isBone ? 0.08 : 0.12;

  // Connections mapping
  const connections = useMemo(() => {
    return [
        [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], // Shoulders and arms
        [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], // Hips and legs
        [15, 17], [15, 19], [15, 21], // Right hand details
        [16, 18], [16, 20], [16, 22]  // Left hand details
    ];
  }, []);

  if (points.length === 0) return null;

  // Calculate Centers
  const headPos = points[0] ? points[0].clone().add(new THREE.Vector3(0, 0.1, 0)) : null;
  const neckPos = points[11] && points[12] ? 
    new THREE.Vector3().addVectors(points[11], points[12]).multiplyScalar(0.5) : null;
  const waistPos = points[23] && points[24] ? 
    new THREE.Vector3().addVectors(points[23], points[24]).multiplyScalar(0.5) : null;

  return (
    <group>
      {/* 1. Main Body Structure */}
      {neckPos && waistPos && (
          <Bone p1={neckPos} p2={waistPos} thickness={torsoThickness} color={mainColor} />
      )}

      {/* 2. Head */}
      {headPos && (
          <mesh position={headPos}>
              <sphereGeometry args={[isBone ? 0.12 : 0.15, 24, 24]} />
              <meshStandardMaterial color={jointColor} roughness={0.6} />
          </mesh>
      )}

      {/* 3. Limbs (Bones) */}
      {connections.map(([startIdx, endIdx], i) => {
        const p1 = points[startIdx];
        const p2 = points[endIdx];
        if (!p1 || !p2) return null;
        return <Bone key={`limb-${i}`} p1={p1} p2={p2} thickness={isBone ? 0.03 : 0.05} color={mainColor} />;
      })}

      {/* 4. Joints and Landmark Dots */}
      {points.map((pos: THREE.Vector3, i: number) => {
        const isDetail = i <= 10 || (i >= 17 && i <= 22);
        const isMainJoint = i === 11 || i === 12 || i === 13 || i === 14 || i === 15 || i === 16 || i === 23 || i === 24;
        
        // Hide small dots in Bone mode for a cleaner look
        if (isDetail && !isBone) {
            return (
                <mesh key={i} position={pos}>
                  <sphereGeometry args={[0.015, 8, 8]} />
                  <meshStandardMaterial color="#CD853F" />
                </mesh>
            );
        }
        
        if (isMainJoint) {
            return (
                <mesh key={i} position={pos}>
                  <sphereGeometry args={[isBone ? 0.04 : 0.06, 16, 16]} />
                  <meshStandardMaterial color={jointColor} />
                </mesh>
            );
        }

        return null;
      })}
    </group>
  );
};

export default LandmarkSkeleton;
