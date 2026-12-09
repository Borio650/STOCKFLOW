import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Package,
  RefreshCw,
  Sparkles,
  WifiOff,
  X,
  AlertTriangle,
} from 'lucide-react';
import { getMovementLabel, getStatusLabel, sanitizeImageUrl } from '../../lib/format.ts';
import { useOnlineStatus } from '../../hooks/useOnlineStatus.ts';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';
import type { MovementType, StockStatus } from '../../types/stockflow.ts';

export const StockStatusText: React.FC<{ status: StockStatus }> = ({ status }) => {
  if (status === 'IN_STOCK') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-ok)] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {getStatusLabel(status)}
      </span>
    );
  }
  if (status === 'LOW_STOCK') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-warn)] whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {getStatusLabel(status)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-out)] whitespace-nowrap">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      {getStatusLabel(status)}
    </span>
  );
};

export const MovementTypeLabel: React.FC<{ type: MovementType }> = ({ type }) => {
  if (type === 'IN') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-ok)] whitespace-nowrap">
        <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
        {getMovementLabel(type)}
      </span>
    );
  }
  if (type === 'OUT') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-out)] whitespace-nowrap">
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        {getMovementLabel(type)}
      </span>
    );
  }
  if (type === 'ADJUSTMENT') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-warn)] whitespace-nowrap">
        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
        {getMovementLabel(type)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-mark)] whitespace-nowrap">
      <Sparkles className="w-3.5 h-3.5 shrink-0" />
      {getMovementLabel(type)}
    </span>
  );
};

export const ProductThumbnail: React.FC<{
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ src, name, size = 'sm' }) => {
  const [failed, setFailed] = useState(false);
  const safeUrl = sanitizeImageUrl(src);
  const dims =
    size === 'lg' ? 'w-16 h-16' : size === 'md' ? 'w-11 h-11' : 'w-9 h-9';

  if (safeUrl && !failed) {
    return (
      <img
        src={safeUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} rounded-xl object-cover border border-[var(--sf-border)] bg-[var(--sf-muted)] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dims} rounded-xl border border-[var(--sf-border)] bg-[var(--sf-muted)] text-[var(--sf-fg-muted)] flex items-center justify-center shrink-0`}
    >
      <Package className={size === 'lg' ? 'w-6 h-6' : 'w-4 h-4'} />
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[20px] px-6 py-12 text-center max-w-lg mx-auto my-6 shadow-[var(--sf-shadow)]">
    <div className="w-11 h-11 rounded-2xl bg-[var(--sf-soft)] border border-[var(--sf-border)] text-[var(--sf-mark)] flex items-center justify-center mx-auto mb-4">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-[var(--sf-fg)]">{title}</h3>
    <p className="mt-1.5 text-sm text-[var(--sf-fg-muted)] leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="sf-primary sf-focus mt-5 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-opacity whitespace-nowrap min-h-[44px]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E1A]/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[22px] p-6 space-y-4 shadow-[var(--sf-pop)]">
        <div className="flex items-start justify-between gap-3">
          <h3 id="confirm-modal-title" className="text-lg font-semibold text-[var(--sf-fg)]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-full text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)] hover:bg-[var(--sf-muted)] transition-colors"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-[var(--sf-fg-muted)] leading-relaxed">{description}</p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="sf-ghost px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap min-h-[40px]"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-full text-sm font-medium text-white transition-colors whitespace-nowrap min-h-[40px] ${
              danger
                ? 'bg-[#D94A4A] hover:bg-[#B83939]'
                : 'sf-primary'
            } disabled:opacity-60`}
          >
            {loading ? 'Traitement...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="sf-focus inline-flex items-center gap-2 rounded-full border border-[var(--sf-border)] bg-[var(--sf-card)] px-3.5 py-2 text-xs font-medium text-[var(--sf-fg)] hover:bg-[var(--sf-soft)] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
      >
        <Download className="w-3.5 h-3.5 text-[var(--sf-mark)]" />
        {compact ? 'Installer' : "Installer l'app"}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="sf-focus inline-flex items-center gap-2 rounded-full border border-[var(--sf-border)] bg-[var(--sf-card)] px-3.5 py-2 text-xs font-medium text-[var(--sf-fg)] hover:bg-[var(--sf-soft)] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
        >
          <Download className="w-3.5 h-3.5 text-[var(--sf-mark)]" />
          Installer
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E1A]/55 p-4">
            <div className="w-full max-w-sm rounded-[22px] bg-[var(--sf-card)] border border-[var(--sf-border)] p-6 space-y-3 shadow-[var(--sf-pop)]">
              <h3 className="text-base font-semibold text-[var(--sf-fg)]">
                Installer STOCKFLOW sur iPhone / iPad
              </h3>
              <p className="text-sm text-[var(--sf-fg-muted)] leading-relaxed">
                1. Touchez le bouton <strong>Partager</strong> dans Safari.<br />
                2. Faites défiler et sélectionnez <strong>Sur l&apos;écran d&apos;accueil</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="sf-primary w-full py-2.5 rounded-full text-sm font-medium"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="rounded-2xl bg-[#E89A35] text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        Connexion Internet interrompue — Une connexion active est requise pour enregistrer des mouvements.
      </span>
    </div>
  );
};
