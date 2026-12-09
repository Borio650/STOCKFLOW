import React, { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { formatDateTimeLocal, formatQuantity } from '../lib/format.ts';
import { EmptyState, MovementTypeLabel } from '../components/ui/DesignPrimitives.tsx';
import { MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import type {
  BusinessMember,
  MovementType,
  Product,
  StockMovement,
} from '../types/stockflow.ts';

interface HistoryProps {
  member: BusinessMember;
  members: BusinessMember[];
  products: Product[];
  movements: StockMovement[];
  searchQuery?: string;
}

export const HistoryPage: React.FC<HistoryProps> = ({
  member,
  members,
  products,
  movements,
  searchQuery = '',
}) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [productId, setProductId] = useState('ALL');
  const [movementType, setMovementType] = useState<'ALL' | MovementType>('ALL');
  const [userId, setUserId] = useState('ALL');

  const filtered = useMemo(() => {
    const fromTime = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toTime = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;
    const q = searchQuery.trim().toLowerCase();

    return movements.filter((m) => {
      if (productId !== 'ALL' && m.productId !== productId) return false;
      if (movementType !== 'ALL' && m.movementType !== movementType) return false;
      if (userId !== 'ALL' && m.userId !== userId) return false;
      const t = m.createdAt.getTime();
      if (fromTime && t < fromTime) return false;
      if (toTime && t > toTime) return false;
      if (q) {
        const hit =
          m.productName.toLowerCase().includes(q) ||
          m.productSku.toLowerCase().includes(q) ||
          m.userName.toLowerCase().includes(q) ||
          (m.reference && m.reference.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [movements, dateFrom, dateTo, productId, movementType, userId, searchQuery]);

  return (
    <div className="space-y-5">
      <div>
        <RiseTitle text="Historique" />
        <p className="mt-1 text-sm text-[var(--sf-fg-muted)] tabular-nums">
          Journal immuable de tous les mouvements de stock ({filtered.length})
        </p>
      </div>

      <MotionCard className="!p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-[var(--sf-fg-muted)] mb-1">
            Du
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-xs text-[var(--sf-fg)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[var(--sf-fg-muted)] mb-1">
            Au
          </label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-xs text-[var(--sf-fg)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[var(--sf-fg-muted)] mb-1">
            Produit
          </label>
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--sf-border)] text-xs bg-[var(--sf-input)] text-[var(--sf-fg)]"
          >
            <option value="ALL">Tous les produits</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[var(--sf-fg-muted)] mb-1">
            Type d&apos;opération
          </label>
          <select
            value={movementType}
            onChange={(e) => setMovementType(e.target.value as typeof movementType)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--sf-border)] text-xs bg-[var(--sf-input)] text-[var(--sf-fg)]"
          >
            <option value="ALL">Toutes les opérations</option>
            <option value="OPENING">Stock initial</option>
            <option value="IN">Entrées</option>
            <option value="OUT">Sorties</option>
            <option value="ADJUSTMENT">Régularisations</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[var(--sf-fg-muted)] mb-1">
            Employé
          </label>
          <select
            value={userId}
            disabled={member.role !== 'OWNER'}
            onChange={(e) => setUserId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--sf-border)] text-xs bg-[var(--sf-input)] text-[var(--sf-fg)] disabled:opacity-60"
          >
            <option value="ALL">
              {member.role === 'OWNER' ? 'Tous les employés' : member.fullName}
            </option>
            {member.role === 'OWNER' &&
              members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.fullName}
                </option>
              ))}
          </select>
        </div>
      </MotionCard>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<History className="w-5 h-5" />}
          title="Aucun mouvement trouvé"
          description="Aucun mouvement ne correspond à la période ou aux filtres sélectionnés."
        />
      ) : (
        <MotionCard className="!p-0 overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--sf-border)] bg-[var(--sf-muted)] text-[11px] font-medium text-[var(--sf-fg-muted)]">
                  <th className="py-3.5 px-5">Date et heure</th>
                  <th className="py-3.5 px-4">Produit</th>
                  <th className="py-3.5 px-4">Opération</th>
                  <th className="py-3.5 px-4 text-right">Variation</th>
                  <th className="py-3.5 px-4 text-right">Avant → Après</th>
                  <th className="py-3.5 px-4">Responsable</th>
                  <th className="py-3.5 px-5">Référence / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-soft)] text-sm">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-[var(--sf-soft)]/35 transition-colors">
                    <td className="py-3 px-5 text-xs text-[var(--sf-fg-muted)] tabular-nums whitespace-nowrap">
                      {formatDateTimeLocal(m.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[var(--sf-fg)]">{m.productName}</p>
                      <p className="text-xs font-mono text-[var(--sf-fg-muted)]">{m.productSku}</p>
                    </td>
                    <td className="py-3 px-4">
                      <MovementTypeLabel type={m.movementType} />
                      {m.reason && (
                        <p className="text-[11px] text-[var(--sf-fg-muted)] mt-0.5">{m.reason}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      <span
                        className={
                          m.quantityDelta > 0
                            ? 'text-[var(--sf-ok)]'
                            : m.quantityDelta < 0
                            ? 'text-[var(--sf-out)]'
                            : 'text-[var(--sf-fg)]'
                        }
                      >
                        {m.quantityDelta > 0
                          ? `+${formatQuantity(m.quantityDelta)}`
                          : formatQuantity(m.quantityDelta)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[var(--sf-fg-muted)]">
                      {formatQuantity(m.previousQuantity)} → {formatQuantity(m.newQuantity)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--sf-fg)]">{m.userName}</td>
                    <td className="py-3 px-5 text-xs text-[var(--sf-fg-muted)] max-w-xs truncate">
                      {[m.reference, m.notes].filter(Boolean).join(' · ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[var(--sf-border-soft)]">
            {filtered.map((m) => (
              <div key={m.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-sm text-[var(--sf-fg)] truncate">
                    {m.productName}
                  </p>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      m.quantityDelta > 0
                        ? 'text-[var(--sf-ok)]'
                        : m.quantityDelta < 0
                        ? 'text-[var(--sf-out)]'
                        : 'text-[var(--sf-fg)]'
                    }`}
                  >
                    {m.quantityDelta > 0
                      ? `+${formatQuantity(m.quantityDelta)}`
                      : formatQuantity(m.quantityDelta)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[var(--sf-fg-muted)]">
                  <MovementTypeLabel type={m.movementType} />
                  <span className="tabular-nums">{formatDateTimeLocal(m.createdAt)}</span>
                </div>
                <p className="text-xs text-[var(--sf-fg-muted)]">
                  {m.userName} · Stock : {formatQuantity(m.previousQuantity)} →{' '}
                  {formatQuantity(m.newQuantity)}
                </p>
              </div>
            ))}
          </div>
        </MotionCard>
      )}
    </div>
  );
};
