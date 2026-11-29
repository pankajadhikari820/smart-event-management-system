import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, StopCircle } from 'lucide-react';

interface QrScannerBoxProps {
  onDecodedPayload: (sessionId: string, eventId: string, token: string) => void;
  disabled?: boolean;
}

export function QrScannerBox({ onDecodedPayload, disabled }: QrScannerBoxProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const parseQrPayload = (raw: string): boolean => {
    try {
      const parsed = JSON.parse(raw) as { s?: string; e?: string; t?: string };
      if (parsed.s && parsed.e && parsed.t) {
        stopCamera();
        onDecodedPayload(parsed.s, parsed.e, parsed.t);
        return true;
      }
    } catch {
      // Ignore malformed scan frames
    }
    return false;
  };

  const scanFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code?.data && parseQrPayload(code.data)) {
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Camera permission unavailable. Use code paste below.'
      );
      stopCamera();
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parseQrPayload(manualText.trim())) {
      setCameraError('Paste the full JSON check-in payload displayed below the organiser QR.');
    } else {
      setCameraError(null);
      setManualText('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {!cameraActive ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void startCamera()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
          >
            <Camera className="w-4 h-4" />
            <span>Open QR Camera</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-medium min-h-[40px]"
          >
            <StopCircle className="w-4 h-4" />
            <span>Stop Camera</span>
          </button>
        )}
      </div>

      {cameraError && (
        <p className="text-xs text-[#DC2626]">{cameraError}</p>
      )}

      {cameraActive && (
        <div className="rounded-xl overflow-hidden border border-[#E5E0D8] dark:border-[#2A2F2A] max-w-sm bg-black">
          <video ref={videoRef} playsInline muted className="w-full h-auto" />
          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          placeholder='Or paste live QR payload {"s":"...","e":"...","t":"..."}'
          className="cems-input font-mono text-xs flex-1"
        />
        <button
          type="submit"
          disabled={disabled || !manualText.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420] min-h-[40px]"
        >
          <QrCode className="w-3.5 h-3.5" />
          <span>Check In</span>
        </button>
      </form>
    </div>
  );
}
