import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  RefreshCw,
  ScanLine,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { tr } from '../lib/i18n.ts';
import { formatLength, type Lang } from '../lib/math.ts';
import type { FabricRoll } from '../lib/types.ts';
import type { ScanMatchResult } from '../lib/scannerMatch.ts';

interface CameraScannerModalProps {
  lang: Lang;
  cutPreviewLabel: string;
  onResolveScan: (rawCode: string, mode: 'select' | 'quick_add') => ScanMatchResult;
  onClose: () => void;
}

interface CameraDeviceOption {
  id: string;
  label: string;
}

const SUPPORTED_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.PDF_417,
];

const READER_ELEMENT_ID = 'fabricos-qr-reader';
const SCAN_COOLDOWN_MS = 1800;

function playFeedbackTone(kind: 'ok' | 'err', muted: boolean) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.17);
      navigator.vibrate?.(60);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      osc.frequency.setValueAtTime(200, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
      navigator.vibrate?.([80, 40, 80]);
    }
    setTimeout(() => ctx.close().catch(() => {}), 350);
  } catch {
    // Ignore audio context restrictions
  }
}

export const CameraScannerModal: React.FC<CameraScannerModalProps> = ({
  lang,
  cutPreviewLabel,
  onResolveScan,
  onClose,
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const closingRef = useRef(false);

  const [scanMode, setScanMode] = useState<'select' | 'quick_add'>('select');
  const [muted, setMuted] = useState(false);
  const [cameras, setCameras] = useState<CameraDeviceOption[]>([]);
  const [cameraIdx, setCameraIdx] = useState(0);
  const [status, setStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMessage, setErrorMessage] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scanCount, setScanCount] = useState(0);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'err';
    title: string;
    detail: string;
    roll?: FabricRoll;
  } | null>(null);

  // Keep refs fresh for the async decode callback without restarting the camera stream
  const scanModeRef = useRef(scanMode);
  const mutedRef = useRef(muted);
  const onResolveRef = useRef(onResolveScan);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    scanModeRef.current = scanMode;
  }, [scanMode]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    onResolveRef.current = onResolveScan;
  }, [onResolveScan]);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const stopScannerSafe = useCallback(async () => {
    const inst = scannerRef.current;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // Already stopped or interrupted
    }
    try {
      inst.clear();
    } catch {
      // Element already unmounted
    }
    scannerRef.current = null;
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const handleDecoded = useCallback(
    async (decodedText: string, forceImmediate = false) => {
      const now = Date.now();
      if (
        !forceImmediate &&
        decodedText === lastScanRef.current.code &&
        now - lastScanRef.current.at < SCAN_COOLDOWN_MS
      ) {
        return;
      }
      lastScanRef.current = { code: decodedText, at: now };

      const mode = scanModeRef.current;
      const result = onResolveRef.current(decodedText, mode);

      if (result.status === 'found') {
        playFeedbackTone('ok', mutedRef.current);
        setScanCount((c) => c + 1);
        setFeedback({
          kind: 'ok',
          title:
            mode === 'quick_add'
              ? `Added cut from ${result.roll.rollCode}`
              : `Selected ${result.roll.rollCode}`,
          detail: `${result.roll.productName} · ${formatLength(result.roll.remainingLengthScaled, 'meter', lang)} left`,
          roll: result.roll,
        });

        if (mode === 'select' && !closingRef.current) {
          closingRef.current = true;
          setTimeout(async () => {
            await stopScannerSafe();
            onCloseRef.current();
          }, 320);
        }
      } else if (result.status === 'depleted') {
        playFeedbackTone('err', mutedRef.current);
        setFeedback({
          kind: 'err',
          title: `${result.roll.rollCode} is empty`,
          detail: 'This roll has 0 m remaining length and cannot be cut.',
          roll: result.roll,
        });
      } else if (result.status === 'rejected') {
        playFeedbackTone('err', mutedRef.current);
        setFeedback({
          kind: 'err',
          title: `Cannot cut ${result.roll.rollCode}`,
          detail: result.reason,
          roll: result.roll,
        });
      } else {
        playFeedbackTone('err', mutedRef.current);
        const snippet = result.query.length > 36 ? `${result.query.slice(0, 36)}…` : result.query;
        setFeedback({
          kind: 'err',
          title: 'Roll not found',
          detail: `No roll, variant, or fabric matched "${snippet}".`,
        });
      }
    },
    [lang, stopScannerSafe]
  );

  const startCamera = useCallback(
    async (preferredCameraId?: string) => {
      setStatus('starting');
      setErrorMessage('');
      await stopScannerSafe();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error');
        setErrorMessage('Camera API is unavailable in this browser or context. Use photo scan or manual input below.');
        return;
      }

      try {
        const scanner = new Html5Qrcode(READER_ELEMENT_ID, {
          verbose: false,
          formatsToSupport: SUPPORTED_FORMATS,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        });
        scannerRef.current = scanner;

        const targetCamera = preferredCameraId ? preferredCameraId : { facingMode: 'environment' };

        await scanner.start(
          targetCamera,
          {
            fps: 12,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
              const size = Math.min(viewfinderWidth, viewfinderHeight);
              const w = Math.max(180, Math.min(340, Math.floor(size * 0.78)));
              const h = Math.max(140, Math.min(260, Math.floor(size * 0.56)));
              return { width: w, height: h };
            },
            disableFlip: false,
          },
          (text) => {
            void handleDecoded(text);
          },
          () => {
            // Frame decode misses are expected continuously; ignore silently
          }
        );

        // Guard against modal closing while camera was still initializing
        if (closingRef.current) {
          await stopScannerSafe();
          return;
        }

        setStatus('active');

        try {
          const caps = scanner.getRunningTrackCameraCapabilities();
          setTorchSupported(Boolean(caps?.torchFeature?.()?.isSupported?.()));
        } catch {
          setTorchSupported(false);
        }

        // Populate camera list after permission is granted so labels are readable
        Html5Qrcode.getCameras()
          .then((list) => {
            if (list && list.length > 0 && !closingRef.current) {
              setCameras(list.map((d) => ({ id: d.id, label: d.label || 'Camera' })));
              if (!preferredCameraId) {
                const backIdx = list.findIndex((d) => /back|rear|environment/i.test(d.label));
                if (backIdx >= 0) setCameraIdx(backIdx);
              }
            }
          })
          .catch(() => {});
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setStatus('error');
        if (/permission|denied|notallowed/i.test(msg)) {
          setErrorMessage('Camera permission was blocked. Allow camera access in your browser, or use Scan Photo / manual entry below.');
        } else if (/notfound|no camera|requested device/i.test(msg)) {
          setErrorMessage('No camera detected on this device. You can still upload a barcode photo or enter the Roll ID below.');
        } else {
          setErrorMessage('Could not start camera stream. Retry, upload a photo, or type the code below.');
        }
      }
    },
    [handleDecoded, stopScannerSafe]
  );

  useEffect(() => {
    closingRef.current = false;
    void startCamera();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closingRef.current = true;
        void stopScannerSafe().then(() => onCloseRef.current());
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      closingRef.current = true;
      window.removeEventListener('keydown', onKeyDown);
      void stopScannerSafe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClose = async () => {
    closingRef.current = true;
    await stopScannerSafe();
    onClose();
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const nextIdx = (cameraIdx + 1) % cameras.length;
    setCameraIdx(nextIdx);
    void startCamera(cameras[nextIdx].id);
  };

  const handleToggleTorch = async () => {
    const inst = scannerRef.current;
    if (!inst || !torchSupported) return;
    try {
      const next = !torchOn;
      await inst.getRunningTrackCameraCapabilities().torchFeature().apply(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const wasRunning = Boolean(scannerRef.current?.isScanning);
    let tempScanner: Html5Qrcode | null = null;
    try {
      if (wasRunning && scannerRef.current) {
        await stopScannerSafe();
      }
      tempScanner = new Html5Qrcode(READER_ELEMENT_ID, {
        verbose: false,
        formatsToSupport: SUPPORTED_FORMATS,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
      const decoded = await tempScanner.scanFile(file, false);
      tempScanner.clear();
      await handleDecoded(decoded, true);
      if (wasRunning && scanModeRef.current === 'quick_add' && !closingRef.current) {
        void startCamera(cameras[cameraIdx]?.id);
      }
    } catch {
      try {
        tempScanner?.clear();
      } catch {
        // Ignore
      }
      playFeedbackTone('err', mutedRef.current);
      setFeedback({
        kind: 'err',
        title: 'No barcode or QR detected',
        detail: 'Try a clearer, well-lit image centered on the roll tag.',
      });
      if (wasRunning && !closingRef.current) {
        void startCamera(cameras[cameraIdx]?.id);
      }
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    void handleDecoded(manualCode.trim(), true);
    setManualCode('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tr('scannerTitle', lang)}
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <ScanLine className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                {tr('scannerTitle', lang)}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">{tr('scannerHint', lang)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Unmute beep' : 'Mute beep'}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleClose()}
              aria-label="Close scanner"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scan Mode Strip */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setScanMode('select')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                scanMode === 'select'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tr('selectMode', lang)}
            </button>
            <button
              type="button"
              onClick={() => setScanMode('quick_add')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                scanMode === 'quick_add'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tr('continuousMode', lang)}
            </button>
          </div>
          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
            {scanMode === 'quick_add'
              ? `Cut: ${cutPreviewLabel}${scanCount > 0 ? ` · ${scanCount} added` : ''}`
              : 'QR · Code 128 · EAN · UPC'}
          </span>
        </div>

        {/* Camera Viewport */}
        <div className="p-4 space-y-3">
          <div className="relative w-full aspect-[4/3] bg-slate-950 rounded-xl overflow-hidden border border-slate-800">
            <div id={READER_ELEMENT_ID} className="w-full h-full" />

            {/* Crisp Corner Reticle Overlay while camera is active */}
            {status === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative w-[76%] h-[58%]">
                  <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-teal-400 rounded-tl-md" />
                  <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-teal-400 rounded-tr-md" />
                  <span className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-teal-400 rounded-bl-md" />
                  <span className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-teal-400 rounded-br-md" />
                  <div className="absolute inset-x-2 inset-y-2 overflow-hidden">
                    <div className="fabricos-scan-line h-0.5 w-full bg-teal-400 shadow-[0_0_12px_rgba(45,212,191,0.9)]" />
                  </div>
                </div>
              </div>
            )}

            {/* Loading Overlay */}
            {status === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 text-slate-300 text-xs">
                <Camera className="w-6 h-6 text-slate-400" />
                <span>Starting camera...</span>
              </div>
            )}

            {/* Error / Fallback Overlay */}
            {status === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 px-6 text-center">
                <AlertCircle className="w-7 h-7 text-amber-400" />
                <p className="text-xs text-slate-200 leading-relaxed max-w-xs">{errorMessage}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void startCamera(cameras[cameraIdx]?.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {tr('uploadPhoto', lang)}
                  </button>
                </div>
              </div>
            )}

            {/* On-frame quick controls */}
            {status === 'active' && (
              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    title="Flashlight"
                    className={`p-2 rounded-lg text-white backdrop-blur-xs transition-colors ${
                      torchOn ? 'bg-amber-500 text-slate-950' : 'bg-slate-900/75 hover:bg-slate-900'
                    }`}
                  >
                    {torchOn ? <FlashlightOff className="w-4 h-4" /> : <Flashlight className="w-4 h-4" />}
                  </button>
                )}
                {cameras.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    title={tr('switchCamera', lang)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white text-[11px] font-medium backdrop-blur-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {tr('switchCamera', lang)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title={tr('uploadPhoto', lang)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white text-[11px] font-medium backdrop-blur-xs"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {tr('uploadPhoto', lang)}
                </button>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFileUpload(e)}
          />

          {/* Match Feedback */}
          {feedback && (
            <div
              className={`rounded-lg border px-3 py-2.5 text-xs flex items-start gap-2 ${
                feedback.kind === 'ok'
                  ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
              }`}
            >
              {feedback.kind === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-600 dark:text-teal-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              )}
              <div className="min-w-0">
                <div className="font-semibold font-mono">{feedback.title}</div>
                <div className="opacity-85 mt-0.5">{feedback.detail}</div>
              </div>
            </div>
          )}

          {/* Direct Code Entry Fallback */}
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={tr('manualCodePlaceholder', lang)}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="px-3.5 py-2 rounded-lg bg-[#0F1E36] dark:bg-[#1D4ED8] text-white text-xs font-medium disabled:opacity-40 whitespace-nowrap"
            >
              Lookup
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
