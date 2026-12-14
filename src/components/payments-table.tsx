"use client";

import { Ban, Receipt } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/modal";
import { Badge, Button, EmptyState, Pagination, StatusBadge, Table, Td, Th, Tr } from "@/components/ui/primitives";
import { cn, formatDate, formatDateTime, formatPeso } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Payment } from "@/lib/types";
import { usePaged } from "@/lib/use-list";

/** Payment history with Void (never edit / delete). Voided rows stay with a strike-through. */
export function PaymentsTable({ payments, showPerson = true, pageSize = 10, resetKey = "" }: { payments: Payment[]; showPerson?: boolean; pageSize?: number; resetKey?: string }) {
  const data = useData();
  const [voiding, setVoiding] = useState<Payment | null>(null);
  const paged = usePaged(payments, pageSize, resetKey);
  if (!data) return null;
  const { idx, actions } = data;

  if (payments.length === 0) return <EmptyState icon={Receipt} title="No payments approved yet" description="Approved payments appear here, including voided ones." />;

  const describe = (p: Payment) => {
    if (p.kind === "slot_purchase") {
      const sale = data.db.sales.find((s) => s.id === p.saleId);
      const slot = sale ? idx.slot.get(sale.slotId) : null;
      return slot ? `Slot purchase · ${idx.group.get(slot.groupId)!.name} position ${slot.position}` : "Slot purchase";
    }
    const cs = p.allocations.map((a) => data.db.contributions.find((c) => c.id === a.contributionId)).filter(Boolean);
    const groups = [...new Set(cs.map((c) => idx.group.get(c!.groupId)!.name))];
    return `${groups.join(", ")} · period ${cs.map((c) => c!.period).join(", ")}`;
  };

  return (
    <>
      <Table>
        <thead>
          <tr>
            <Th>Transaction</Th>
            {showPerson && <Th>Payer</Th>}
            <Th>Applies to</Th>
            <Th align="right">Amount</Th>
            <Th>Method · ref</Th>
            <Th>Received</Th>
            <Th>Approved</Th>
            <Th>Status</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((p) => (
            <Tr key={p.id} className={cn(p.voided && "text-muted")}>
              <Td>
                <span className={cn("num text-[13px]", p.voided && "line-through")}>{p.id}</span>
                <div className="text-xs text-muted">{p.kind === "slot_purchase" ? "Slot purchase" : "Contribution"}</div>
              </Td>
              {showPerson && (
                <Td>
                  <Link href={`/people/${p.personId}`} className="hover:text-primary-700">
                    {idx.person.get(p.personId)?.fullName}
                  </Link>
                </Td>
              )}
              <Td className="max-w-64">
                <span className={cn("line-clamp-2 text-[13px]", p.voided && "line-through")}>{describe(p)}</span>
              </Td>
              <Td align="right">
                <span className={cn(p.voided && "line-through")}>{formatPeso(p.amount)}</span>
              </Td>
              <Td className="text-[13px]">
                {p.method}
                {p.reference && <div className="num text-xs text-muted">{p.reference}</div>}
              </Td>
              <Td className="text-[13px] whitespace-nowrap">{formatDate(p.dateReceived)}</Td>
              <Td className="text-xs whitespace-nowrap text-muted">
                {formatDateTime(p.recordedAt)}
                <div>{p.recordedBy}</div>
              </Td>
              <Td>
                {p.voided ? (
                  <div>
                    <StatusBadge status="Voided" />
                    <p className="mt-1 max-w-48 text-xs text-muted" title={p.voided.reason}>
                      {p.voided.reason}
                    </p>
                  </div>
                ) : (
                  <Badge tone="green" dot>
                    Paid
                  </Badge>
                )}
              </Td>
              <Td align="right">
                {!p.voided && p.kind === "contribution" && (
                  <Button variant="ghost" size="sm" icon={Ban} onClick={() => setVoiding(p)} className="text-red-600 hover:bg-red-50">
                    Void
                  </Button>
                )}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <Pagination {...paged} onPage={paged.setPage} />
      <ConfirmDialog
        open={!!voiding}
        onClose={() => setVoiding(null)}
        tone="danger"
        title="Void this payment?"
        confirmLabel="Void payment"
        loadingText="Voiding…"
        description={
          voiding && (
            <>
              <p>
                {formatPeso(voiding.amount)} from {idx.person.get(voiding.personId)?.fullName}, received {formatDate(voiding.dateReceived)} ({voiding.id}).
              </p>
              <p className="mt-2 text-muted">The entry stays in history with a strike-through and the balance recalculates. Approve the correct payment again afterwards.</p>
            </>
          )
        }
        reason={{ label: "Reason for voiding", placeholder: "e.g. Wrong member selected" }}
        onConfirm={async (reason) => (await actions.voidPayment(voiding!.id, reason)).ok}
      />
    </>
  );
}
