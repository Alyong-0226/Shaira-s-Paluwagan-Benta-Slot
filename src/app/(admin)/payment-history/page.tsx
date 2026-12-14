"use client";

import { Download } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { PaymentsTable } from "@/components/payments-table";
import { Button, Card, Input, PageHeader, SearchInput, Select } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { centsPlain, downloadCSV } from "@/lib/ledger";
import { SectionTabs } from "@/components/layout/section-tabs";
import { useData } from "@/lib/store";

export default function PaymentHistoryPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={0} />}>
      <PaymentHistory />
    </Suspense>
  );
}

function PaymentHistory() {
  const data = useData();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [group, setGroup] = useState("all");
  const [method, setMethod] = useState("all");
  const [kind, setKind] = useState("all");
  const [state, setState] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const history = useMemo(() => {
    if (!data) return null;
    const { db, idx } = data;
    const term = q.trim().toLowerCase();
    return db.payments
      .filter((p) => {
        if (term && !(idx.person.get(p.personId)?.fullName ?? "").toLowerCase().includes(term)) return false;
        if (method !== "all" && p.method !== method) return false;
        if (kind !== "all" && p.kind !== kind) return false;
        if (state === "active" && p.voided) return false;
        if (state === "voided" && !p.voided) return false;
        if (from && p.dateReceived < from) return false;
        if (to && p.dateReceived > to) return false;
        if (group !== "all") {
          const gids = p.allocations.map((a) => db.contributions.find((c) => c.id === a.contributionId)?.groupId);
          const sale = p.saleId ? db.sales.find((s) => s.id === p.saleId) : null;
          if (sale) gids.push(idx.slot.get(sale.slotId)?.groupId);
          if (!gids.includes(group)) return false;
        }
        return true;
      })
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }, [data, q, group, method, kind, state, from, to]);

  if (!data || !history) return <PageSkeleton cards={0} cols={7} />;
  const { db, idx } = data;

  return (
    <div>
      <PageHeader
        title="Payment History"
        description="Every approved payment, newest first. Payments are never edited or deleted: a mistake is voided with a reason and stays here."
        actions={
          <Button
            variant="secondary"
            icon={Download}
            onClick={() =>
              downloadCSV(
                "payment-history.csv",
                ["Transaction ID", "Type", "Payer", "Amount", "Method", "Reference", "Date received", "Approved at", "Approved by", "Status", "Void reason"],
                history.map((p) => [p.id, p.kind === "slot_purchase" ? "Slot purchase" : "Contribution", idx.person.get(p.personId)?.fullName ?? "", centsPlain(p.amount), p.method, p.reference ?? "", p.dateReceived, p.recordedAt, p.recordedBy, p.voided ? "Voided" : "Paid", p.voided?.reason ?? ""])
              )
            }
          >
            Export CSV
          </Button>
        }
      />
      <SectionTabs section="payments" />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:p-4 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchInput value={q} onChange={setQ} placeholder="Search by name" className="lg:w-72" />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Group" className="sm:w-48">
              <option value="all">All groups</option>
              {db.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            <Select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type" className="sm:w-40">
              <option value="all">All types</option>
              <option value="contribution">Contribution</option>
              <option value="slot_purchase">Slot purchase</option>
            </Select>
            <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Method" className="sm:w-40">
              <option value="all">All methods</option>
              {[...db.settings.paymentMethods, "Payout deduction"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
            <Select value={state} onChange={(e) => setState(e.target.value)} aria-label="Status" className="sm:w-32">
              <option value="all">All</option>
              <option value="active">Paid</option>
              <option value="voided">Voided</option>
            </Select>
            <div className="col-span-2 flex items-center gap-2">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="sm:w-40" />
              <span className="text-muted">–</span>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="sm:w-40" />
            </div>
          </div>
        </div>
        <PaymentsTable payments={history} pageSize={15} resetKey={`${q}${group}${method}${kind}${state}${from}${to}`} />
      </Card>
    </div>
  );
}
