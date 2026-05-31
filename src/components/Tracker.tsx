import React, { useEffect, useRef, useState } from 'react';

// Using globals loaded from CDN in index.html to avoid Vite bundling issues
const Holistic = (window as any).Holistic;
const Camera = (window as any).Camera;
const drawingUtils = (window as any);

interface TrackerProps {
  onResults: (results: any) => void;
}

const Tracker: React.FC<TrackerProps> = ({ onResults }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  // Fetch available cameras
  useEffect(() => {
    navigator.mediaDevices.enumerateDevices()
      .then(mediaDevices => {
        const videoDevices = mediaDevices.filter(device => device.kind === 'videoinput');
        setDevices(videoDevices);
        if (videoDevices.length > 0 && !selectedDeviceId) {
            setSelectedDeviceId(videoDevices[0].deviceId);
        }
      })
      .catch(err => console.error("Error fetching devices:", err));
  }, []);

  useEffect(() => {
    if (!videoRef.current || !canvasRef.current || !selectedDeviceId) return;

    const videoElement = videoRef.current;
    const canvasElement = canvasRef.current;
    const canvasCtx = canvasElement.getContext('2d')!;

    let camera: any = null;

    const holistic = new Holistic({
      locateFile: (file: string) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${file}`;
      },
    });

    holistic.setOptions({
      modelComplexity: 0,
      smoothLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
      refineFaceLandmarks: true,
    });

    holistic.onResults((results: any) => {
      // Draw landmarks on canvas
      canvasCtx.save();
      canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
      
      // Draw the video frame mirrored
      canvasCtx.scale(-1, 1);
      canvasCtx.translate(-canvasElement.width, 0);
      canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);
      canvasCtx.restore();

      // Drawing Helpers
      const { drawConnectors, drawLandmarks } = drawingUtils;
      const { POSE_CONNECTIONS, FACEMESH_TESSELATION, HAND_CONNECTIONS } = (window as any);

      canvasCtx.save();
      canvasCtx.scale(-1, 1);
      canvasCtx.translate(-canvasElement.width, 0);

      if (results.poseLandmarks) {
        drawConnectors(canvasCtx, results.poseLandmarks, POSE_CONNECTIONS, { color: '#00FF00', lineWidth: 2 });
        drawLandmarks(canvasCtx, results.poseLandmarks, { color: '#FF0000', lineWidth: 1, radius: 2 });
      }
      if (results.faceLandmarks) {
        drawConnectors(canvasCtx, results.faceLandmarks, FACEMESH_TESSELATION, { color: '#C0C0C070', lineWidth: 1 });
      }
      if (results.leftHandLandmarks) {
        drawConnectors(canvasCtx, results.leftHandLandmarks, HAND_CONNECTIONS, { color: '#CC0000', lineWidth: 2 });
        drawLandmarks(canvasCtx, results.leftHandLandmarks, { color: '#00FF00', lineWidth: 1, radius: 2 });
      }
      if (results.rightHandLandmarks) {
        drawConnectors(canvasCtx, results.rightHandLandmarks, HAND_CONNECTIONS, { color: '#0066ff', lineWidth: 2 });
        drawLandmarks(canvasCtx, results.rightHandLandmarks, { color: '#00FF00', lineWidth: 1, radius: 2 });
      }
      canvasCtx.restore();

      onResults(results);
    });

    // Custom camera initialization to force a specific device
    navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: selectedDeviceId } }
    }).then((stream) => {
        videoElement.srcObject = stream;
        videoElement.play();
        
        // Feed frames to MediaPipe manually since we bypassed their Camera util to select device
        let animationFrameId: number;
        const sendFrame = async () => {
            if (!videoElement.paused && !videoElement.ended) {
                try {
                    await holistic.send({ image: videoElement });
                } catch (e) {
                    console.error("MediaPipe Error:", e);
                }
            }
            animationFrameId = requestAnimationFrame(sendFrame);
        };
        videoElement.onloadeddata = () => {
             sendFrame();
        }
    }).catch(err => console.error("Error accessing camera:", err));

    return () => {
      if (videoElement.srcObject) {
          (videoElement.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      }
      holistic.close();
    };
  }, [selectedDeviceId, onResults]);

  return (
    <div className="tracker-container" style={{
      position: 'absolute',
      bottom: '20px',
      left: '20px',
      zIndex: 10,
      display: 'flex',
      flexDirection: 'column',
      gap: '10px'
    }}>
      <select 
        value={selectedDeviceId} 
        onChange={(e) => setSelectedDeviceId(e.target.value)}
        style={{
            padding: '5px',
            borderRadius: '4px',
            backgroundColor: 'rgba(0,0,0,0.7)',
            color: 'white',
            border: '1px solid #aa3bff',
            outline: 'none'
        }}
      >
        {devices.map(device => (
            <option key={device.deviceId} value={device.deviceId}>
                {device.label || `Camera ${device.deviceId.substring(0, 5)}...`}
            </option>
        ))}
      </select>
      <video
        ref={videoRef}
        id="input-video"
        style={{ display: 'none' }}
      />
      <canvas
        ref={canvasRef}
        width="240"
        height="180"
        style={{
          borderRadius: '8px',
          border: '2px solid white',
          backgroundColor: '#000',
        }}
      />
    </div>
  );
};

export default Tracker;
