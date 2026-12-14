"use client";

import { ArrowLeftRight, Download, ShoppingBag, Tag, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { Avatar, Button, Card, EmptyState, PageHeader, Pagination, SearchInput, Select, StatCard, StatusBadge, Table, Td, Th, Tr } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { remainingOn } from "@/lib/domain";
import { formatDate, formatPeso } from "@/lib/format";
import { centsPlain, downloadCSV } from "@/lib/ledger";
import { useData } from "@/lib/store";
import { SectionTabs } from "@/components/layout/section-tabs";
import { usePaged } from "@/lib/use-list";

/** Buyer Management: everyone who reserved or bought a slot through Benta Slot, one row per purchase. */
export default function BuyersPage() {
  const data = useData();
  const flows = useFlows();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");

  const view = useMemo(() => {
    if (!data) return null;
    const { db, idx } = data;
    const purchases = db.sales
      .filter((s) => s.buyerId && s.status !== "Available")
      .map((s) => {
        const slot = idx.slot.get(s.slotId)!;
        const g = idx.group.get(slot.groupId)!;
        // Buyers pay no contributions; older records may still show some under the buyer's name.
        const mine = (idx.contributionsBySlot.get(slot.id) ?? []).filter((c) => c.payerId === s.buyerId);
        return {
          s,
          buyer: idx.person.get(s.buyerId!)!,
          seller: idx.person.get(s.sellerId),
          slot,
          g,
          paid: mine.reduce((a, c) => a + Math.min(idx.paid.get(c.id) ?? 0, c.amountDue), 0),
          balance: mine.reduce((a, c) => a + remainingOn(idx, c), 0),
          payout: idx.payoutBySlot.get(slot.id),
        };
      })
      .sort((a, b) => (b.s.transferredAt ?? b.s.reservedAt ?? b.s.listedAt).localeCompare(a.s.transferredAt ?? a.s.reservedAt ?? a.s.listedAt));
    const term = q.trim().toLowerCase();
    const rows = purchases.filter(
      (r) => (!term || r.buyer.fullName.toLowerCase().includes(term)) && (status === "all" || r.s.status === status)
    );
    const active = purchases.filter((r) => r.s.status !== "Cancelled");
    return {
      rows,
      buyers: new Set(active.map((r) => r.buyer.id)).size,
      reserved: active.filter((r) => r.s.status === "Reserved").length,
      bought: active.filter((r) => r.s.status === "Transferred" || r.s.status === "Completed").length,
      spent: active.filter((r) => r.s.status !== "Reserved").reduce((a, r) => a + r.s.price, 0),
    };
  }, [data, q, status]);

  const paged = usePaged(view?.rows ?? [], 15, `${q}${status}`);
  if (!data || !view) return <PageSkeleton cols={8} />;

  return (
    <div>
      <PageHeader
        title="Buyer Management"
        description="People who reserved or bought a slot through Benta Slot. Buyers do not log in. Each bought slot keeps its own payment record."
        actions={
          <>
            <Button
              variant="secondary"
              icon={Download}
              onClick={() =>
                downloadCSV(
                  "buyers.csv",
                  ["Buyer", "Contact", "Group", "Position", "Seller", "Price", "Sale status", "Transferred", "Paid as holder", "Remaining balance"],
                  view.rows.map((r) => [r.buyer.fullName, r.buyer.contactNumber, r.g.name, r.slot.position, r.seller?.fullName ?? "", centsPlain(r.s.price), r.s.status, r.s.transferredAt ?? "", centsPlain(r.paid), centsPlain(r.balance)])
                )
              }
            >
              Export CSV
            </Button>
            <Button icon={Tag} onClick={() => flows.sellSlot()}>
              Sell a Slot
            </Button>
          </>
        }
      />
      <SectionTabs section="benta" />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total buyers" icon={ShoppingBag} tone="violet" value={view.buyers} />
        <StatCard label="Reserved" icon={ArrowLeftRight} tone="amber" value={view.reserved} />
        <StatCard label="Slots bought" icon={ArrowLeftRight} tone="green" value={view.bought} />
        <StatCard label="Paid for slots" icon={Wallet} tone="sky" value={formatPeso(view.spent)} />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Search by name" className="sm:w-80" />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Sale status" className="sm:w-44">
            <option value="all">All sale statuses</option>
            <option value="Reserved">Reserved</option>
            <option value="Transferred">Transferred</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </Select>
        </div>
        {view.rows.length === 0 ? (
          <EmptyState icon={ShoppingBag} title="No buyers here" description="Buyers appear once a listed slot is reserved for them in Benta Slot Management." />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Buyer</Th>
                  <Th>Slot bought</Th>
                  <Th>Seller</Th>
                  <Th align="right">Price</Th>
                  <Th>Sale status</Th>
                  <Th align="right">Paid as holder</Th>
                  <Th align="right">Remaining balance</Th>
                  <Th>Payout</Th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((r) => (
                  <Tr key={r.s.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={r.buyer.fullName} size="sm" />
                        <div className="min-w-0">
                          <Link href={`/people/${r.buyer.id}`} className="hover:text-primary-700">
                            {r.buyer.fullName}
                          </Link>
                          <p className="text-xs text-muted">{r.buyer.contactNumber || "No contact number"}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Link href={`/groups/${r.g.id}`} className="hover:text-primary-700">
                        {r.g.name}
                      </Link>
                      <div className="text-xs text-muted">Position {r.slot.position}</div>
                    </Td>
                    <Td className="text-[13px]">{r.seller?.fullName ?? "—"}</Td>
                    <Td align="right">{formatPeso(r.s.price)}</Td>
                    <Td>
                      <StatusBadge status={r.s.status} />
                      <div className="mt-0.5 text-xs text-muted">{formatDate(r.s.transferredAt ?? r.s.reservedAt ?? r.s.listedAt)}</div>
                    </Td>
                    <Td align="right">{r.s.status === "Reserved" || r.s.status === "Cancelled" ? "—" : formatPeso(r.paid)}</Td>
                    <Td align="right">{r.s.status === "Reserved" || r.s.status === "Cancelled" ? "—" : formatPeso(r.balance)}</Td>
                    <Td className="text-[13px] whitespace-nowrap">
                      {r.payout ? (
                        <>
                          {formatPeso(r.payout.scheduledAmount)}
                          <div className="text-xs text-muted">{formatDate(r.payout.scheduledDate)}</div>
                        </>
                      ) : (
                        "—"
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...paged} onPage={paged.setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
