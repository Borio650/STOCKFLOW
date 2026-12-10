import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Package,
  Plus,
  Save,
} from 'lucide-react';
import { formatDateTimeLocal, formatQuantity } from '../lib/format.ts';
import { computeInventoryDifference } from '../lib/stockMath.ts';
import {
  createInventorySession,
  listInventoryItems,
  listInventorySessions,
  saveInventoryCountDraft,
  validateInventorySession,
} from '../services/firestoreService.ts';
import { ConfirmModal, EmptyState } from '../components/ui/DesignPrimitives.tsx';
import { MagneticButton, MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import type {
  AppPage,
  Business,
  BusinessMember,
  InventoryItem,
  InventorySession,
  Product,
} from '../types/stockflow.ts';

interface InventoryProps {
  business: Business;
  member: BusinessMember;
  products: Product[];
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export const InventoryPage: React.FC<InventoryProps> = ({
  business,
  member,
  products,
  onRefresh,
  onNavigate,
}) => {
  const [sessions, setSessions] = useState<InventorySession[]>([]);
  const [activeSession, setActiveSession] = useState<InventorySession | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [sessionNotes, setSessionNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSessions = async (preferredSessionId?: string) => {
    setLoading(true);
    try {
      const list = await listInventorySessions(business.id);
      setSessions(list);
      const preferred = preferredSessionId
        ? list.find((s) => s.id === preferredSessionId)
        : undefined;
      const draft = list.find((s) => s.status === 'DRAFT');
      const target = preferred ?? draft ?? list[0] ?? null;
      if (target) {
        await openSession(target);
      } else {
        setActiveSession(null);
        setItems([]);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Impossible de charger les sessions d'inventaire."
      );
    } finally {
      setLoading(false);
    }
  };

  const openSession = async (sess: InventorySession) => {
    setActiveSession(sess);
    setSessionNotes(sess.notes ?? '');
    setErrorMsg(null);
    try {
      const loadedItems = await listInventoryItems(business.id, sess.id);
      setItems(loadedItems);
    } catch (err) {
      setItems([]);
      setErrorMsg(
        err instanceof Error ? err.message : "Impossible de charger les articles de la session."
      );
    }
  };

  useEffect(() => {
    loadSessions();
  }, [business.id]);

  const handleStartNew = async () => {
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const sessionId = await createInventorySession(
        business.id,
        { uid: member.uid, fullName: member.fullName },
        products
      );
      const list = await listInventorySessions(business.id);
      setSessions(list);
      const created = list.find((s) => s.id === sessionId);
      if (created) await openSession(created);
      setFeedback('Nouvelle session d’inventaire démarrée.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible de créer l'inventaire.");
    } finally {
      setSaving(false);
    }
  };

  const updateItemCount = (productId: string, countedRaw: string) => {
    const parsed = Number(countedRaw);
    if (countedRaw !== '' && !Number.isFinite(parsed)) return;
    const val = countedRaw === '' ? 0 : Math.max(0, parsed);
    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const diff = computeInventoryDifference(item.expectedQuantity, val);
        return { ...item, countedQuantity: val, difference: diff };
      })
    );
  };

  const updateItemNote = (productId: string, notes: string) => {
    setItems((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, notes } : item))
    );
  };

  const handleSaveDraft = async () => {
    if (!activeSession) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await saveInventoryCountDraft(
        business.id,
        activeSession.id,
        items.map((i) => ({
          productId: i.productId,
          expectedQuantity: i.expectedQuantity,
          countedQuantity: i.countedQuantity,
          notes: i.notes,
        })),
        sessionNotes
      );
      setFeedback('Brouillon d’inventaire sauvegardé.');
      await loadSessions(activeSession.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleValidate = async () => {
    if (!activeSession) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    const validatedSessionId = activeSession.id;
    try {
      await validateInventorySession(
        business.id,
        validatedSessionId,
        { uid: member.uid, fullName: member.fullName },
        items,
        sessionNotes
      );
      setConfirmOpen(false);
      setFeedback(
        'Inventaire validé. Les écarts ont généré des mouvements de régularisation traçables.'
      );
      await onRefresh();
      await loadSessions(validatedSessionId);
    } catch (err) {
      setConfirmOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setSaving(false);
    }
  };

  const activeProducts = products.filter((p) => p.isActive);
  const discrepancies = items.filter((i) => i.difference !== 0);
  const missingJustifications = discrepancies.filter((i) => !i.notes?.trim());

  if (activeProducts.length === 0) {
    return (
      <EmptyState
        icon={<Package className="w-5 h-5" />}
        title="Aucun produit actif à inventorier"
        description="Ajoutez d'abord des articles dans votre catalogue avant de lancer un inventaire physique."
        actionLabel="Aller aux produits"
        onAction={() => onNavigate('products')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <RiseTitle text="Inventaire physique" />
          <p className="mt-1 text-sm text-[var(--sf-fg-muted)]">
            Comptez vos rayons et régularisez les écarts par mouvements traçables
          </p>
        </div>
        {!sessions.some((s) => s.status === 'DRAFT') && (
          <MagneticButton className="sf-primary" disabled={saving} onClick={handleStartNew}>
            <Plus className="w-4 h-4" />
            Démarrer un inventaire
          </MagneticButton>
        )}
      </div>

      {feedback && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-[#15966B]/10 border border-[#15966B]/25 text-xs text-[var(--sf-ok)]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)]">
          {errorMsg}
        </div>
      )}

      {/* Sélecteur de session */}
      {sessions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {sessions.slice(0, 8).map((s) => {
            const selected = activeSession?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => openSession(s)}
                className={`px-4 py-2 rounded-full text-xs font-medium transition-colors ${
                  selected
                    ? 'sf-primary text-white'
                    : 'sf-ghost text-[var(--sf-fg)]'
                }`}
              >
                {s.status === 'DRAFT' ? 'En cours' : 'Clôturé'} · {formatDateTimeLocal(s.startedAt)}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="h-48 bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[20px] animate-pulse" />
      ) : !activeSession ? (
        <EmptyState
          icon={<ClipboardCheck className="w-5 h-5" />}
          title="Aucun inventaire enregistré"
          description="Démarrez une session d'inventaire physique pour comparer vos rayons avec les quantités théoriques."
          actionLabel="Démarrer un inventaire"
          onAction={handleStartNew}
        />
      ) : (
        <MotionCard className="!p-0 overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[var(--sf-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">
                Session d&apos;inventaire —{' '}
                {activeSession.status === 'DRAFT' ? 'Brouillon en cours' : 'Validée et clôturée'}
              </h2>
              <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5 tabular-nums">
                {items.length} article(s) · {discrepancies.length} écart(s) détecté(s) · Par{' '}
                {activeSession.userName}
              </p>
            </div>

            {activeSession.status === 'DRAFT' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveDraft}
                  className="sf-ghost inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium min-h-[38px]"
                >
                  <Save className="w-3.5 h-3.5" />
                  Enregistrer le brouillon
                </button>
                <button
                  type="button"
                  disabled={saving || missingJustifications.length > 0}
                  onClick={() => setConfirmOpen(true)}
                  className="sf-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium disabled:opacity-50 min-h-[38px]"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  Valider l&apos;inventaire
                </button>
              </div>
            )}
          </div>

          {activeSession.status === 'DRAFT' && missingJustifications.length > 0 && (
            <div className="px-6 py-2.5 bg-[#E89A35]/10 border-b border-[#E89A35]/20 text-xs text-[var(--sf-warn)]">
              Justification requise pour {missingJustifications.length} article(s) présentant un
              écart avant validation.
            </div>
          )}

          {/* Tableau Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--sf-border)] bg-[var(--sf-muted)] text-[11px] font-medium text-[var(--sf-fg-muted)]">
                  <th className="py-3.5 px-5">Produit</th>
                  <th className="py-3.5 px-4 text-right">Théorique</th>
                  <th className="py-3.5 px-4 text-right">Compté physique</th>
                  <th className="py-3.5 px-4 text-right">Écart</th>
                  <th className="py-3.5 px-5">Justification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-soft)] text-sm">
                {items.map((item) => (
                  <tr key={item.productId} className="hover:bg-[var(--sf-soft)]/35 transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-medium text-[var(--sf-fg)]">{item.productName}</p>
                      <p className="text-xs font-mono text-[var(--sf-fg-muted)]">
                        {item.productSku}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--sf-fg-muted)]">
                      {formatQuantity(item.expectedQuantity)} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {activeSession.status === 'DRAFT' ? (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.countedQuantity}
                          onChange={(e) => updateItemCount(item.productId, e.target.value)}
                          className="w-28 px-2.5 py-1.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-right font-mono text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                        />
                      ) : (
                        <span className="font-mono tabular-nums text-[var(--sf-fg)]">
                          {formatQuantity(item.countedQuantity)} {item.unit}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      <span
                        className={
                          item.difference > 0
                            ? 'text-[var(--sf-ok)]'
                            : item.difference < 0
                            ? 'text-[var(--sf-out)]'
                            : 'text-[var(--sf-fg-muted)]'
                        }
                      >
                        {item.difference > 0
                          ? `+${formatQuantity(item.difference)}`
                          : formatQuantity(item.difference)}
                      </span>
                    </td>
                    <td className="py-3 px-5">
                      {activeSession.status === 'DRAFT' ? (
                        <input
                          type="text"
                          maxLength={400}
                          value={item.notes ?? ''}
                          onChange={(e) => updateItemNote(item.productId, e.target.value)}
                          placeholder={
                            item.difference !== 0 ? 'Justification obligatoire...' : 'Optionnel'
                          }
                          className={`w-full px-3 py-1.5 rounded-xl border text-xs bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30 ${
                            item.difference !== 0 && !item.notes?.trim()
                              ? 'border-[#E89A35]'
                              : 'border-[var(--sf-border)]'
                          }`}
                        />
                      ) : (
                        <span className="text-xs text-[var(--sf-fg-muted)]">
                          {item.notes || '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Fiches Mobile */}
          <div className="md:hidden divide-y divide-[var(--sf-border-soft)]">
            {items.map((item) => (
              <div key={item.productId} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-sm text-[var(--sf-fg)]">{item.productName}</p>
                    <p className="text-xs font-mono text-[var(--sf-fg-muted)]">
                      {item.productSku} · Théorique : {formatQuantity(item.expectedQuantity)}{' '}
                      {item.unit}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      item.difference > 0
                        ? 'text-[var(--sf-ok)]'
                        : item.difference < 0
                        ? 'text-[var(--sf-out)]'
                        : 'text-[var(--sf-fg-muted)]'
                    }`}
                  >
                    Écart :{' '}
                    {item.difference > 0
                      ? `+${formatQuantity(item.difference)}`
                      : formatQuantity(item.difference)}
                  </span>
                </div>
                {activeSession.status === 'DRAFT' ? (
                  <div className="grid grid-cols-1 gap-2">
                    <label className="text-xs text-[var(--sf-fg-muted)]">
                      Quantité comptée
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.countedQuantity}
                        onChange={(e) => updateItemCount(item.productId, e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] font-mono text-sm text-[var(--sf-fg)]"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={item.notes ?? ''}
                      onChange={(e) => updateItemNote(item.productId, e.target.value)}
                      placeholder={
                        item.difference !== 0 ? 'Justification obligatoire...' : 'Note facultative'
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-xs text-[var(--sf-fg)]"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-[var(--sf-fg-muted)]">
                    Compté : {formatQuantity(item.countedQuantity)} {item.unit} ·{' '}
                    {item.notes || 'Sans note'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </MotionCard>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Valider et régulariser l'inventaire ?"
        description={`Cette action va clôturer la session et générer ${discrepancies.length} mouvement(s) de régularisation (ADJUSTMENT) dans l'historique immuable.`}
        confirmLabel="Valider l'inventaire"
        loading={saving}
        onConfirm={handleValidate}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
