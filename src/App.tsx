import React, { useState, useCallback, useRef } from 'react';
import './App.css';
import VRMViewer from './components/VRMViewer';
import Tracker from './components/Tracker';
import { VRM, VRMExpressionPresetName, VRMHumanBoneName } from '@pixiv/three-vrm';
import { Face, Pose, Hand, type TFace, type TPose, type THand } from 'kalidokit';

console.log('App component loaded');

const DEFAULT_VRM_URL = 'https://raw.githubusercontent.com/pixiv/three-vrm/master/packages/three-vrm/examples/models/three-vrm-girl.vrm';

// Simple Lerp function for smoothing
const lerp = (start: number, end: number, amt: number) => {
    return (1 - amt) * start + amt * end;
};

function App() {
  const [vrmUrl, setVrmUrl] = useState<string>(DEFAULT_VRM_URL);
  const [vrm, setVrm] = useState<VRM | null>(null);
  const [isTracking, setIsTracking] = useState<boolean>(true);
  const [bgColor, setBgColor] = useState<string>('#202020');
  const [appMode, setAppMode] = useState<'vrm' | 'wooden' | 'bone'>('vrm');
  const [rawLandmarks, setRawLandmarks] = useState<any>(null);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [headPitchOffset, setHeadPitchOffset] = useState<number>(0.2); // Default offset for high camera
  const vrmRef = useRef<VRM | null>(null);

  const backgrounds = ['#202020', '#00ff00', '#000000'];
  const toggleBg = () => {
    const currentIndex = backgrounds.indexOf(bgColor);
    setBgColor(backgrounds[(currentIndex + 1) % backgrounds.length]);
  };
  
  const toggleMode = () => {
    if (appMode === 'vrm') setAppMode('wooden');
    else if (appMode === 'wooden') setAppMode('bone');
    else setAppMode('vrm');
  };
  
  // Ref to store previous rotations for smoothing
  const prevRotations = useRef<Record<string, { x: number, y: number, z: number }>>({});

  const handleVrmLoad = useCallback((loadedVrm: VRM) => {
    console.log('VRM Loaded successfully');
    setVrm(loadedVrm);
    vrmRef.current = loadedVrm;
    setLoadError(false);
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setVrmUrl(url);
      setLoadError(false);
    }
  };

  const handleResults = useCallback((results: any) => {
    if (!isTracking) return;
    const currentVrm = vrmRef.current;
    if (!currentVrm) return;

    try {
      const { faceLandmarks, poseLandmarks, rightHandLandmarks, leftHandLandmarks, poseWorldLandmarks } = results;

      // 1. Face Tracking
      if (faceLandmarks && faceLandmarks.length > 0) {
        const riggedFace = Face.solve(faceLandmarks, {
          runtime: 'mediapipe',
        });
        if (riggedFace) {
            rigFace(currentVrm, riggedFace);
        }
      }

      // 2. Pose Tracking
      const poseData = (poseWorldLandmarks && poseWorldLandmarks.length > 0) ? poseWorldLandmarks : poseLandmarks;
      if (poseData && poseData.length > 0) {
        const riggedPose = Pose.solve(poseData, poseLandmarks, {
          runtime: 'mediapipe',
        });
        if (riggedPose) {
            rigPose(currentVrm, riggedPose);
        }
      }

      // 3. Hand Tracking
      if (rightHandLandmarks && rightHandLandmarks.length > 0) {
        const riggedRightHand = Hand.solve(rightHandLandmarks, 'Right');
        if (riggedRightHand) rigHand(currentVrm, riggedRightHand, 'Right');
      }
      if (leftHandLandmarks && leftHandLandmarks.length > 0) {
        const riggedLeftHand = Hand.solve(leftHandLandmarks, 'Left');
        if (riggedLeftHand) rigHand(currentVrm, riggedLeftHand, 'Left');
      }

      // Store raw landmarks for Skeleton Mode
      if (poseWorldLandmarks) {
        setRawLandmarks(poseWorldLandmarks);
      } else if (poseLandmarks) {
        setRawLandmarks(poseLandmarks);
      }
      
    } catch (error) {
      console.error('Rigging Error:', error);
    }
  }, [isTracking]);

  // Helper to safely set rotation with LERP smoothing
  const setSafeRotation = (boneName: string, bone: any, rotation: { x: number; y: number; z: number }, lerpAmt = 0.3) => {
    if (!bone) return;
    
    // Get previous rotation or default to 0
    if (!prevRotations.current[boneName]) {
        prevRotations.current[boneName] = { x: 0, y: 0, z: 0 };
    }
    
    const prev = prevRotations.current[boneName];
    
    // Target values
    const targetX = isFinite(rotation.x) ? rotation.x : prev.x;
    const targetY = isFinite(rotation.y) ? rotation.y : prev.y;
    const targetZ = isFinite(rotation.z) ? rotation.z : prev.z;
    
    // Apply Lerp
    const nextX = lerp(prev.x, targetX, lerpAmt);
    const nextY = lerp(prev.y, targetY, lerpAmt);
    const nextZ = lerp(prev.z, targetZ, lerpAmt);
    
    // Update bone and store for next frame
    bone.rotation.set(nextX, nextY, nextZ);
    prevRotations.current[boneName] = { x: nextX, y: nextY, z: nextZ };
  };

  // Helper functions to apply rigged data to VRM
  const rigFace = (vrm: VRM, riggedFace: TFace) => {
    if (!vrm.humanoid || !vrm.expressionManager) return;

    const head = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Head);
    const neck = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Neck);
    
    if (head && riggedFace.head) {
        // Apply pitch offset (X-axis) to compensate for high camera angle
        const adjustedX = riggedFace.head.x + headPitchOffset;
        
        setSafeRotation('head', head, { x: adjustedX * 0.5, y: riggedFace.head.y * 0.5, z: riggedFace.head.z * 0.5 }, 0.4);
        if (neck) {
            setSafeRotation('neck', neck, { x: adjustedX * 0.5, y: riggedFace.head.y * 0.5, z: riggedFace.head.z * 0.5 }, 0.4);
        }
    }

    // Expressions (Blendshapes)
    const mouth = riggedFace.mouth.shape;
    vrm.expressionManager.setValue(VRMExpressionPresetName.Aa, isFinite(mouth.A) ? mouth.A : 0);
    vrm.expressionManager.setValue(VRMExpressionPresetName.Ee, isFinite(mouth.E) ? mouth.E : 0);
    vrm.expressionManager.setValue(VRMExpressionPresetName.Ii, isFinite(mouth.I) ? mouth.I : 0);
    vrm.expressionManager.setValue(VRMExpressionPresetName.Oo, isFinite(mouth.O) ? mouth.O : 0);
    vrm.expressionManager.setValue(VRMExpressionPresetName.Uu, isFinite(mouth.U) ? mouth.U : 0);
    
    // Eyes
    const blinkLeft = isFinite(riggedFace.eye.l) ? riggedFace.eye.l : 0;
    const blinkRight = isFinite(riggedFace.eye.r) ? riggedFace.eye.r : 0;

    // VRM usually expects 1 for fully closed. 
    // Thresholding to ensure eyes can fully open and close
    const finalBlinkL = blinkLeft > 0.8 ? 1 : (blinkLeft < 0.3 ? 0 : blinkLeft);
    const finalBlinkR = blinkRight > 0.8 ? 1 : (blinkRight < 0.3 ? 0 : blinkRight);

    vrm.expressionManager.setValue(VRMExpressionPresetName.BlinkLeft, finalBlinkL);
    vrm.expressionManager.setValue(VRMExpressionPresetName.BlinkRight, finalBlinkR);
  };

  const rigPose = (vrm: VRM, riggedPose: TPose) => {
    if (!vrm.humanoid) return;

    const setBone = (boneName: VRMHumanBoneName, rotation: any, multiplier = 1.0, lerpPower = 0.1) => {
      if (!rotation) return;
      const bone = vrm.humanoid!.getNormalizedBoneNode(boneName);
      if (bone) {
          setSafeRotation(boneName, bone, {
              x: rotation.x * multiplier,
              y: rotation.y * multiplier,
              z: rotation.z * multiplier
          }, lerpPower); 
      }
    };

    // Hips
    const hips = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Hips);
    if (hips && riggedPose.Hips) {
        if (riggedPose.Hips.rotation) setSafeRotation('Hips', hips, riggedPose.Hips.rotation, 0.1);
        if (riggedPose.Hips.position) {
            hips.position.x = isFinite(riggedPose.Hips.position.x) ? -riggedPose.Hips.position.x : 0;
            hips.position.y = isFinite(riggedPose.Hips.position.y) ? riggedPose.Hips.position.y : 0;
            hips.position.z = isFinite(riggedPose.Hips.position.z) ? -riggedPose.Hips.position.z : 0;
        }
    }

    // Upper Body
    setBone(VRMHumanBoneName.Spine, riggedPose.Spine, 1.0, 0.08);
    setBone(VRMHumanBoneName.UpperChest, riggedPose.UpperChest, 1.0, 0.08);
    
    // Arms
    setBone(VRMHumanBoneName.RightUpperArm, riggedPose.RightUpperArm, 1.0, 0.1);
    setBone(VRMHumanBoneName.RightLowerArm, riggedPose.RightLowerArm, 1.0, 0.1);
    setBone(VRMHumanBoneName.LeftUpperArm, riggedPose.LeftUpperArm, 1.0, 0.1);
    setBone(VRMHumanBoneName.LeftLowerArm, riggedPose.LeftLowerArm, 1.0, 0.1);

    // Legs
    setBone(VRMHumanBoneName.RightUpperLeg, riggedPose.RightUpperLeg);
    setBone(VRMHumanBoneName.RightLowerLeg, riggedPose.RightLowerLeg);
    setBone(VRMHumanBoneName.LeftUpperLeg, riggedPose.LeftUpperLeg);
    setBone(VRMHumanBoneName.LeftLowerLeg, riggedPose.LeftLowerLeg);
  };

  const rigHand = (vrm: VRM, riggedHand: any, side: 'Left' | 'Right') => {
    if (!vrm.humanoid) return;

    const prefix = side === 'Left' ? 'Left' : 'Right';
    const setBone = (boneName: VRMHumanBoneName, rotation: any) => {
        if (!rotation) return;
        const bone = vrm.humanoid!.getNormalizedBoneNode(boneName);
        setSafeRotation(boneName, bone, rotation, 0.3);
    };

    // Wrist
    setBone(side === 'Left' ? VRMHumanBoneName.LeftWrist : VRMHumanBoneName.RightWrist, riggedHand[`${prefix}Wrist`]);

    // Fingers
    const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];
    const joints = ['Proximal', 'Intermediate', 'Distal'];

    fingers.forEach(f => {
        joints.forEach(j => {
            const boneName = `${prefix}${f}${j}` as VRMHumanBoneName;
            if (riggedHand[`${prefix}${f}${j}`]) {
                setBone(boneName, riggedHand[`${prefix}${f}${j}`]);
            }
        });
    });
  };

  return (
    <div className="App">
      <VRMViewer 
        vrmUrl={vrmUrl} 
        onLoad={handleVrmLoad} 
        bgColor={bgColor} 
        mode={appMode} 
        poseLandmarks={rawLandmarks} 
      />
      <Tracker onResults={handleResults} />
      <div className="overlay">
        <h1>Web VTuber Prototype</h1>
        <div className="controls" style={{ marginTop: '10px', pointerEvents: 'auto', display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <div className="offset-controls" style={{ display: 'flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(0,0,0,0.5)', padding: '5px 10px', borderRadius: '4px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>고개 보정:</span>
            <button onClick={() => setHeadPitchOffset(prev => prev + 0.05)} style={{ padding: '2px 8px', cursor: 'pointer' }}>↑</button>
            <button onClick={() => setHeadPitchOffset(prev => prev - 0.05)} style={{ padding: '2px 8px', cursor: 'pointer' }}>↓</button>
            <button onClick={() => setHeadPitchOffset(0)} style={{ padding: '2px 8px', cursor: 'pointer', fontSize: '0.7rem' }}>초기화</button>
          </div>
          <button 
            onClick={toggleMode}
            style={{
              backgroundColor: appMode === 'vrm' ? '#0084ff' : (appMode === 'wooden' ? '#8B4513' : '#777'),
              color: 'white',
              padding: '8px 16px',
              borderRadius: '4px',
              cursor: 'pointer',
              border: 'none',
              fontWeight: 'bold'
            }}
          >
            {appMode === 'vrm' ? '나무 인형 모드' : (appMode === 'wooden' ? '회색 뼈 모드' : '아바타 모드')}
          </button>
          <button 
            onClick={toggleBg}
            style={{
              backgroundColor: '#444',
              color: 'white',
              padding: '8px 16px',
              borderRadius: '4px',
              cursor: 'pointer',
              border: 'none',
              fontWeight: 'bold'
            }}
          >
            배경색 변경
          </button>
          <button 
            onClick={() => setIsTracking(!isTracking)}
            style={{
              backgroundColor: isTracking ? '#ff4b4b' : '#4bff4b',
              color: 'white',
              padding: '8px 16px',
              borderRadius: '4px',
              cursor: 'pointer',
              border: 'none',
              fontWeight: 'bold'
            }}
          >
            {isTracking ? '추적 일시정지' : '추적 시작'}
          </button>
          <label htmlFor="vrm-upload" style={{
            backgroundColor: '#aa3bff',
            color: 'white',
            padding: '8px 16px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '0.9rem',
            fontWeight: 'bold'
          }}>
            나의 VRM 아바타 올리기
          </label>
          <input 
            id="vrm-upload" 
            type="file" 
            accept=".vrm" 
            onChange={handleFileChange} 
            style={{ display: 'none' }}
          />
        </div>
        <p style={{ marginTop: '15px' }}>
          {vrm ? 'Avatar Loaded' : (vrmUrl === DEFAULT_VRM_URL ? 'Loading Default Avatar...' : 'Loading Avatar...')}
        </p>
        {(!vrm && vrmUrl === DEFAULT_VRM_URL) && (
            <p style={{ fontSize: '0.8rem', color: '#ffaaaa' }}>
                기본 아바타 로딩 실패 시 [나의 VRM 아바타 올리기]를 이용해 주세요.
            </p>
        )}
      </div>
    </div>
  );
}

export default App;
