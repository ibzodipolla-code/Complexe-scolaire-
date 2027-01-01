import { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Check } from 'lucide-react';
import { Modal } from '@/components/ui';

export function CameraCaptureModal({
  onCapture,
  onClose,
}: {
  onCapture: (file: File) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const stopStream = (): void => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Appareil photo non pris en charge sur ce navigateur. Utilisez l’import de fichier.');
      return;
    }
    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((stream) => {
        if (!active) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      })
      .catch(() => {
        if (active) {
          setError('Accès à la caméra refusé ou indisponible. Vous pouvez importer une photo depuis votre appareil.');
        }
      });

    return () => {
      active = false;
      stopStream();
    };
  }, []);

  const takePhoto = (): void => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setCapturedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
      },
      'image/jpeg',
      0.88,
    );
  };

  const retake = (): void => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setCapturedBlob(null);
  };

  const confirm = (): void => {
    if (!capturedBlob) return;
    const file = new File([capturedBlob], `exercice-${Date.now()}.jpg`, { type: 'image/jpeg' });
    stopStream();
    onCapture(file);
  };

  return (
    <Modal title="Photographier mon exercice" onClose={() => { stopStream(); onClose(); }} wide>
      {error ? (
        <div className="form-error" role="alert">{error}</div>
      ) : (
        <div className="camera-capture-wrap">
          {previewUrl ? (
            <img src={previewUrl} alt="Photo capturée" className="camera-preview-media" />
          ) : (
            <video ref={videoRef} playsInline muted className="camera-preview-media" />
          )}
          <canvas ref={canvasRef} hidden />
        </div>
      )}

      <div className="modal-actions">
        <button className="btn" type="button" onClick={() => { stopStream(); onClose(); }}>
          Fermer
        </button>
        {!error && !previewUrl && (
          <button className="btn btn-primary" type="button" onClick={takePhoto}>
            <Camera size={15} /> Prendre la photo
          </button>
        )}
        {previewUrl && (
          <>
            <button className="btn" type="button" onClick={retake}>
              <RotateCcw size={15} /> Reprendre
            </button>
            <button className="btn btn-primary" type="button" onClick={confirm}>
              <Check size={15} /> Utiliser cette photo
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
