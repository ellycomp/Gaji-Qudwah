import React, { useRef, useState } from 'react';
import { Eraser, PenTool, Trash2, Upload } from 'lucide-react';
import {
  exportDrawnSignatureCanvas,
  processSignatureImageFile,
} from '../utils/qrSignature';

interface SignatureUploaderProps {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  helperText?: string;
}

export const SignatureUploader: React.FC<SignatureUploaderProps> = ({
  value,
  onChange,
  label = 'Unggah Tanda Tangan (Bahan QR Code)',
  helperText = 'Unggah gambar tanda tangan (PNG/JPG) atau gambar langsung sebagai bahan tanda tangan elektronik QR Code.',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  const [showPad, setShowPad] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setIsProcessing(true);
    try {
      const processed = await processSignatureImageFile(file);
      onChange(processed);
      setShowPad(false);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses file tanda tangan.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCanvasPoint(e);
    ctx.strokeStyle = '#0B1C30';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleUseDrawing = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    setUploadError(null);
    try {
      const dataUrl = exportDrawnSignatureCanvas(canvas);
      onChange(dataUrl);
      setShowPad(false);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan.'
      );
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-medium text-[#404752]">{label}</span>
        <span className="text-[11px] text-[#707783]">{helperText}</span>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="p-2.5 rounded-xl bg-[#FFDAD6] text-[#410002] text-xs font-medium"
        >
          {uploadError}
        </div>
      )}

      {value && !showPad && (
        <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#CBD5E1] flex items-center justify-between gap-3">
          <div className="bg-white rounded-lg border border-[#E2E8F0] px-3 py-1.5 flex items-center justify-center min-h-[56px] max-w-[200px]">
            <img
              src={value}
              alt="Pratinjau tanda tangan"
              className="max-h-14 object-contain"
            />
          </div>
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#BA1A1A] hover:bg-[#FFDAD6]/60 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EAF1FF] text-[#005EA4] text-xs font-semibold hover:bg-[#D3E4FF] cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isProcessing
              ? 'Memproses...'
              : value
                ? 'Ganti Gambar TTD'
                : 'Unggah Gambar TTD'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowPad((prev) => !prev);
            setHasStroke(false);
          }}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white text-[#0B1C30] border border-[#CBD5E1] text-xs font-semibold hover:bg-[#EFF4FF] cursor-pointer whitespace-nowrap"
        >
          <PenTool className="w-3.5 h-3.5 shrink-0 text-[#005EA4]" />
          <span>{showPad ? 'Tutup Kanvas' : 'Gambar Tanda Tangan'}</span>
        </button>
      </div>

      {showPad && (
        <div className="p-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] flex flex-col gap-2.5">
          <p className="text-[11px] text-[#404752]">
            Goreskan tanda tangan di kotak putih di bawah ini:
          </p>
          <canvas
            ref={canvasRef}
            width={420}
            height={160}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-32 rounded-lg bg-white border border-[#CBD5E1] touch-none cursor-crosshair"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleClearCanvas}
              className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#404752] hover:bg-[#EFF4FF] cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Bersihkan</span>
            </button>
            <button
              type="button"
              disabled={!hasStroke}
              onClick={handleUseDrawing}
              className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-lg bg-[#006E1C] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <span>Pakai Tanda Tangan Ini</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
