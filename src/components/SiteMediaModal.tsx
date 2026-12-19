import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  Move,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SiteMediaMap, SiteMediaSlotId } from '../types';
import {
  SITE_MEDIA_SLOTS,
  SITE_MEDIA_SLOT_MAP,
  getMediaTransformStyle,
  removeSiteMediaSlot,
  saveSiteMediaSlot,
} from '../services/siteMediaService';
import { compressImageToDataUrl } from '../utils/imageUpload';

interface SiteMediaModalProps {
  open: boolean;
  mentorUid: string;
  mentorPhotoFallback: string;
  siteMedia: SiteMediaMap;
  initialSlotId?: SiteMediaSlotId;
  onClose: () => void;
  onMediaSaved?: (slotId: SiteMediaSlotId, dataUrl?: string) => void;
}

export function SiteMediaModal({
  open,
  mentorUid,
  mentorPhotoFallback,
  siteMedia,
  initialSlotId = 'perfil',
  onClose,
  onMediaSaved,
}: SiteMediaModalProps) {
  const [selectedSlotId, setSelectedSlotId] = useState<SiteMediaSlotId>(initialSlotId);
  const [draftUrl, setDraftUrl] = useState('');
  const [focusX, setFocusX] = useState(50);
  const [focusY, setFocusY] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [altText, setAltText] = useState('');
  const [legenda, setLegenda] = useState('');
  const [hasNewUpload, setHasNewUpload] = useState(false);

  const [processingFile, setProcessingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number; fx: number; fy: number } | null>(null);

  const selectedMeta = SITE_MEDIA_SLOT_MAP[selectedSlotId];
  const savedItem = siteMedia[selectedSlotId];

  const resolveDisplayDefault = useMemo(() => {
    if (selectedSlotId === 'perfil') {
      return savedItem?.imageDataUrl || mentorPhotoFallback || selectedMeta.defaultUrl || '';
    }
    return savedItem?.imageDataUrl || selectedMeta.defaultUrl || '';
  }, [selectedSlotId, savedItem, mentorPhotoFallback, selectedMeta]);

  useEffect(() => {
    if (!open) return;
    setSelectedSlotId(initialSlotId);
  }, [open, initialSlotId]);

  useEffect(() => {
    if (!open) return;
    const item = siteMedia[selectedSlotId];
    const meta = SITE_MEDIA_SLOT_MAP[selectedSlotId];
    setDraftUrl(
      item?.imageDataUrl ||
        (selectedSlotId === 'perfil' ? mentorPhotoFallback : meta.defaultUrl) ||
        '',
    );
    setFocusX(item?.focusX ?? meta.defaultFocusX);
    setFocusY(item?.focusY ?? meta.defaultFocusY);
    setZoom(item?.zoom ?? 1);
    setAltText(item?.altText ?? meta.defaultAlt);
    setLegenda(item?.legenda ?? '');
    setHasNewUpload(false);
    setConfirmRemove(false);
    setErrorMsg('');
    setSuccessMsg('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedSlotId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const perfilSlots = SITE_MEDIA_SLOTS.filter((s) => s.group === 'perfil');
  const landingSlots = SITE_MEDIA_SLOTS.filter((s) => s.group === 'landing');

  const isCustomSaved = Boolean(savedItem?.imageDataUrl);
  const hasDirtyChanges =
    hasNewUpload ||
    focusX !== (savedItem?.focusX ?? selectedMeta.defaultFocusX) ||
    focusY !== (savedItem?.focusY ?? selectedMeta.defaultFocusY) ||
    zoom !== (savedItem?.zoom ?? 1) ||
    altText.trim() !== (savedItem?.altText ?? selectedMeta.defaultAlt).trim() ||
    legenda.trim() !== (savedItem?.legenda ?? '').trim();

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setProcessingFile(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setDraftUrl(dataUrl);
      setHasNewUpload(true);
      setConfirmRemove(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível processar esta imagem agora.',
      );
    } finally {
      setProcessingFile(false);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draftUrl) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    dragOriginRef.current = {
      x: event.clientX,
      y: event.clientY,
      fx: focusX,
      fy: focusY,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragOriginRef.current || !previewRef.current) return;
    const rect = previewRef.current.getBoundingClientRect();
    const dx = event.clientX - dragOriginRef.current.x;
    const dy = event.clientY - dragOriginRef.current.y;
    const factorX = rect.width > 0 ? 100 / rect.width : 0.4;
    const factorY = rect.height > 0 ? 100 / rect.height : 0.4;
    // Natural drag direction: dragging right reveals left side (smaller focusX)
    const nextX = Math.max(0, Math.min(100, Math.round(dragOriginRef.current.fx - dx * factorX)));
    const nextY = Math.max(0, Math.min(100, Math.round(dragOriginRef.current.fy - dy * factorY)));
    setFocusX(nextX);
    setFocusY(nextY);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  const handleSave = async () => {
    const targetUrl = draftUrl || resolveDisplayDefault;
    if (!targetUrl) {
      setErrorMsg('Envie uma imagem antes de salvar este espaço.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await saveSiteMediaSlot(mentorUid, {
        slotId: selectedSlotId,
        imageDataUrl: targetUrl,
        focusX,
        focusY,
        zoom,
        altText: altText.trim() || selectedMeta.defaultAlt,
        legenda,
      });
      setHasNewUpload(false);
      onMediaSaved?.(selectedSlotId, targetUrl);
      setSuccessMsg(
        selectedSlotId === 'perfil'
          ? 'Foto de perfil atualizada no painel e na tela inicial.'
          : 'Foto salva e sincronizada em tempo real na tela inicial.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar esta mídia agora.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setRemoving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await removeSiteMediaSlot(selectedSlotId);
      setDraftUrl(selectedMeta.defaultUrl || '');
      setFocusX(selectedMeta.defaultFocusX);
      setFocusY(selectedMeta.defaultFocusY);
      setZoom(1);
      setAltText(selectedMeta.defaultAlt);
      setLegenda('');
      setHasNewUpload(false);
      setConfirmRemove(false);
      onMediaSaved?.(selectedSlotId, selectedMeta.defaultUrl);
      setSuccessMsg(
        selectedMeta.defaultUrl
          ? 'Foto restaurada para a imagem padrão do site.'
          : 'Foto removida da página inicial.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível remover esta mídia agora.',
      );
    } finally {
      setRemoving(false);
    }
  };

  const renderSlotButton = (slotId: SiteMediaSlotId) => {
    const meta = SITE_MEDIA_SLOT_MAP[slotId];
    const item = siteMedia[slotId];
    const isActive = slotId === selectedSlotId;
    const thumbUrl =
      item?.imageDataUrl ||
      (slotId === 'perfil' ? mentorPhotoFallback : meta.defaultUrl) ||
      '';
    const statusLabel = item
      ? 'Personalizada'
      : meta.defaultUrl
        ? 'Padrão'
        : 'Opcional';

    return (
      <button
        key={slotId}
        type="button"
        onClick={() => setSelectedSlotId(slotId)}
        className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-all ${
          isActive
            ? 'bg-[#EFEDF4] ring-1 ring-[#D7CFE8]'
            : 'bg-[#FDFCF8] hover:bg-stone-50'
        }`}
      >
        <div
          className={`relative h-12 w-12 shrink-0 overflow-hidden bg-stone-100 ${
            meta.isCircle ? 'rounded-full' : 'rounded-xl'
          }`}
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt=""
              className="h-full w-full object-cover"
              style={getMediaTransformStyle(item, meta.defaultFocusX, meta.defaultFocusY)}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-stone-300">
              <ImageIcon className="h-4 w-4" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-[#292524]">{meta.label}</p>
          <p className="mt-0.5 truncate text-[11px] text-[#78716C]">{meta.location}</p>
          <span
            className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
              item
                ? 'bg-[#E8EFE8] text-[#2F4A32]'
                : meta.defaultUrl
                  ? 'bg-stone-100 text-[#78716C]'
                  : 'bg-[#FFE4E1]/50 text-[#7C3E3B]'
            }`}
          >
            {statusLabel}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/35 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-modal flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2.25rem]">
        {/* Modal Header */}
        <header className="flex items-center justify-between gap-4 border-b border-stone-200/75 bg-white/65 px-5 py-4 backdrop-blur-sm sm:px-7">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFE4E1] text-[#7C3E3B]">
                <Camera className="h-3.5 w-3.5" />
              </span>
              <h2
                id="media-modal-title"
                className="text-lg font-medium tracking-tight text-[#292524]"
              >
                Fotos & Mídia do Site
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#78716C]">
              Tudo o que você salvar aqui atualiza em tempo real na tela inicial pública.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerenciador de fotos"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-100 text-[#78716C] transition-colors hover:bg-stone-200/70 hover:text-[#292524]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Modal Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left Column: Slot Selector */}
          <aside className="space-y-5 border-b border-stone-200/60 bg-white/70 p-4 sm:p-5 lg:col-span-4 lg:border-r lg:border-b-0">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2 px-1">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[#78716C]">
                  Perfil da Mentora
                </p>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8EFE8] px-2 py-0.5 text-[10px] font-medium text-[#2F4A32]">
                  <Sparkles className="h-2.5 w-2.5" />
                  Sincronizada
                </span>
              </div>
              <div className="space-y-2">{perfilSlots.map((slot) => renderSlotButton(slot.id))}</div>
            </div>

            <div>
              <p className="mb-2 px-1 text-[11px] font-medium uppercase tracking-wide text-[#78716C]">
                Portfólio da Landing Page
              </p>
              <div className="space-y-2">
                {landingSlots.map((slot) => renderSlotButton(slot.id))}
              </div>
            </div>
          </aside>

          {/* Right Column: Live Framing Preview & Controls */}
          <div className="space-y-5 p-5 sm:p-7 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-medium text-[#292524]">{selectedMeta.label}</h3>
                <p className="mt-0.5 text-xs text-[#78716C]">{selectedMeta.description}</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={processingFile || saving}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#FFB7B2] px-4 text-xs font-medium text-[#292524] shadow-soft transition-colors hover:bg-[#FFA6A0] disabled:opacity-60"
              >
                {processingFile ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {draftUrl ? 'Trocar foto' : 'Enviar foto'}
              </button>
            </div>

            {/* Interactive Crop / Focus Preview */}
            <div className="rounded-[2rem] bg-white p-4 shadow-soft">
              <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px] text-[#78716C]">
                <span className="inline-flex items-center gap-1.5">
                  <Move className="h-3.5 w-3.5 text-[#D97872]" />
                  {draftUrl
                    ? 'Arraste sobre a foto para ajustar o enquadramento'
                    : 'Envie uma foto para pré-visualizar o enquadramento'}
                </span>
                {draftUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusX(selectedMeta.defaultFocusX);
                      setFocusY(selectedMeta.defaultFocusY);
                      setZoom(1);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#292524] hover:text-[#D97872]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Centralizar
                  </button>
                )}
              </div>

              <div className="flex justify-center">
                <div
                  ref={previewRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={`relative w-full overflow-hidden bg-gradient-to-br from-[#FFE4E1]/40 via-[#FDFCF8] to-[#E8EFE8]/60 select-none ${
                    selectedMeta.isCircle
                      ? 'aspect-square max-w-[200px] rounded-full'
                      : `${selectedMeta.aspectClass} max-h-[300px] rounded-[1.5rem]`
                  } ${draftUrl ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
                >
                  {draftUrl ? (
                    <img
                      src={draftUrl}
                      alt={altText || selectedMeta.defaultAlt}
                      draggable={false}
                      className="h-full w-full object-cover"
                      style={getMediaTransformStyle(
                        { focusX, focusY, zoom },
                        selectedMeta.defaultFocusX,
                        selectedMeta.defaultFocusY,
                      )}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-[#78716C] transition-colors hover:text-[#292524]"
                    >
                      <ImageIcon className="h-8 w-8 text-stone-300" />
                      <span className="text-xs font-medium">
                        Clique para selecionar JPG, PNG ou WebP
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {draftUrl && (
                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-stone-100 pt-4 sm:grid-cols-3">
                  <label className="space-y-1 text-[11px] text-[#78716C]">
                    <div className="flex justify-between">
                      <span>Foco horizontal</span>
                      <span className="tabular-nums font-medium text-[#292524]">{focusX}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={focusX}
                      onChange={(e) => setFocusX(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-[#D97872]"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-[#78716C]">
                    <div className="flex justify-between">
                      <span>Foco vertical</span>
                      <span className="tabular-nums font-medium text-[#292524]">{focusY}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={focusY}
                      onChange={(e) => setFocusY(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-[#D97872]"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-[#78716C]">
                    <div className="flex justify-between">
                      <span>Zoom / recorte</span>
                      <span className="tabular-nums font-medium text-[#292524]">
                        {zoom.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={2}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-[#D97872]"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Alt text & optional caption */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#292524]">
                  Texto alternativo (acessibilidade)
                </span>
                <input
                  type="text"
                  maxLength={200}
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  placeholder={selectedMeta.defaultAlt}
                  className="h-10 w-full rounded-2xl border border-stone-200 bg-white px-3.5 text-xs text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#292524]">Legenda (opcional)</span>
                <input
                  type="text"
                  maxLength={160}
                  value={legenda}
                  onChange={(e) => setLegenda(e.target.value)}
                  placeholder="Ex.: Turma Medicina UFC"
                  className="h-10 w-full rounded-2xl border border-stone-200 bg-white px-3.5 text-xs text-[#292524] placeholder:text-stone-400 focus:border-[#FFB7B2] focus:outline-none"
                />
              </label>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-2xl bg-[#FFE4E1]/75 px-4 py-2.5 text-xs text-[#7C3E3B]"
              >
                {errorMsg}
              </p>
            )}

            {successMsg && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-2xl bg-[#E8EFE8] px-4 py-2.5 text-xs font-medium text-[#2F4A32]"
              >
                <Check className="h-3.5 w-3.5" />
                {successMsg}
              </p>
            )}

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/70 pt-4">
              <div>
                {isCustomSaved ? (
                  confirmRemove ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRemove()}
                        disabled={removing}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FFE4E1] px-4 text-xs font-medium text-[#7C3E3B]"
                      >
                        {removing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemove(false)}
                        className="h-9 rounded-full bg-stone-100 px-3 text-xs text-[#78716C]"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[#7C3E3B] transition-colors hover:bg-[#FFE4E1]/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {selectedMeta.defaultUrl ? 'Restaurar padrão' : 'Remover foto'}
                    </button>
                  )
                ) : (
                  <span className="text-[11px] text-[#78716C]">
                    {selectedMeta.defaultUrl
                      ? 'Usando a imagem padrão do site.'
                      : 'Nenhuma foto enviada neste espaço.'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-full border border-stone-200 bg-white px-4 text-xs font-medium text-[#292524] hover:bg-stone-50"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving || processingFile || !draftUrl || (!hasDirtyChanges && isCustomSaved)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#292524] px-5 text-xs font-medium text-white shadow-soft transition-colors hover:bg-stone-700 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Salvar foto
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
