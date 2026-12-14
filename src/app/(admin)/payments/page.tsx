"use client";

import { BadgeCheck, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { ApprovePaymentForm } from "@/components/flows/record-payment";
import { Avatar, Button, Card, CardHeader, EmptyState, PageHeader, Pagination, Select, StatusBadge, Table, Tabs, Td, Th, Tr } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { remainingOn } from "@/lib/domain";
import { addDays, daysBetween, formatDate, formatPeso, relativeDays } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID } from "@/lib/types";
import { SectionTabs } from "@/components/layout/section-tabs";
import { usePaged } from "@/lib/use-list";

type Tab = "overdue" | "due";

export default function PaymentApprovalsPage() {
  return (
    <Suspense fallback={<PageSkeleton cards={0} />}>
      <PaymentApprovals />
    </Suspense>
  );
}

function PaymentApprovals() {
  const data = useData();
  const flows = useFlows();
  const router = useRouter();
  const params = useSearchParams();
  const tab: Tab = params.get("tab") === "due" ? "due" : "overdue";
  const setTab = (t: Tab) => router.replace(`/payments?tab=${t}`, { scroll: false });
  const [group, setGroup] = useState("all");
  const [preset, setPreset] = useState<{ personId?: ID; contributionId?: ID; n: number }>({ n: 0 });
  const formRef = useRef<HTMLDivElement>(null);

  const lists = useMemo(() => {
    if (!data) return null;
    const { db, idx, today } = data;
    const unpaid = db.contributions.filter((c) => idx.cStatus.get(c.id) !== "Paid" && c.payerId && !idx.group.get(c.groupId)?.archived && (group === "all" || c.groupId === group));
    const overdue = unpaid.filter((c) => idx.cStatus.get(c.id) === "Overdue").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const due = unpaid.filter((c) => idx.cStatus.get(c.id) === "Unpaid" && c.dueDate <= addDays(today, 14)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return { overdue, due };
  }, [data, group]);

  const rows = tab === "overdue" ? lists?.overdue ?? [] : lists?.due ?? [];
  const paged = usePaged(rows, 10, `${tab}${group}`);

  if (!data || !lists) return <PageSkeleton cards={0} cols={7} />;
  const { db, idx, today } = data;

  const approveRow = (personId: ID, contributionId: ID) => {
    setPreset((p) => ({ personId, contributionId, n: p.n + 1 }));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div>
      <PageHeader
        title="Payment Approvals"
        description="Members send their proof of payment through Messenger. When you see the money in your account, approve it here in one step."
        actions={
          <>
            <Button icon={BadgeCheck} onClick={() => flows.recordPayment()}>
              Approve Payment
            </Button>
          </>
        }
      />
      <SectionTabs section="payments" />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div ref={formRef} className="scroll-mt-20 xl:col-span-2">
          <Card className="xl:sticky xl:top-20">
            <CardHeader title="Approve a payment" icon={BadgeCheck} description="Search the member, pick the group and period, then approve." />
            <div className="p-4 sm:p-5">
              <ApprovePaymentForm key={preset.n} presetPersonId={preset.personId} presetContributionId={preset.contributionId} onAddPerson={() => flows.addPerson()} />
            </div>
          </Card>
        </div>

        <Card className="overflow-hidden xl:col-span-3">
          <Tabs
            className="px-3 sm:px-4"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "overdue", label: "Overdue", count: lists.overdue.length },
              { value: "due", label: "Unpaid · due in 14 days", count: lists.due.length },
            ]}
          />
          <div className="border-b border-line p-3 sm:p-4">
            <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Group" className="sm:w-56">
              <option value="all">All groups</option>
              {db.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={CheckCircle2} title={tab === "overdue" ? "No overdue contributions" : "Nothing unpaid in the next 14 days"} description="Everyone is up to date." />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Member</Th>
                    <Th>Group · period</Th>
                    <Th>Due date</Th>
                    <Th align="right">Amount</Th>
                    <Th>Status</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((c) => {
                    const p = idx.person.get(c.payerId!)!;
                    const st = idx.cStatus.get(c.id)!;
                    const late = daysBetween(c.dueDate, today);
                    return (
                      <Tr key={c.id}>
                        <Td>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={p.fullName} size="sm" />
                            <Link href={`/people/${p.id}`} className="hover:text-primary-700">
                              {p.fullName}
                            </Link>
                          </div>
                        </Td>
                        <Td>
                          <Link href={`/groups/${c.groupId}`} className="hover:text-primary-700">
                            {idx.group.get(c.groupId)!.name}
                          </Link>
                          <div className="text-xs text-muted">
                            Position {idx.slot.get(c.slotId)!.position} · period {c.period}
                          </div>
                        </Td>
                        <Td className="text-[13px] whitespace-nowrap">
                          {formatDate(c.dueDate)}
                          <div className={st === "Overdue" ? "text-xs text-red-600" : "text-xs text-muted"}>{st === "Overdue" ? `${late} day(s) late` : relativeDays(c.dueDate, today)}</div>
                        </Td>
                        <Td align="right">{formatPeso(remainingOn(idx, c))}</Td>
                        <Td>
                          <StatusBadge status={st} />
                        </Td>
                        <Td align="right">
                          <Button size="sm" variant="secondary" icon={BadgeCheck} onClick={() => approveRow(p.id, c.id)}>
                            Approve
                          </Button>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
              <Pagination {...paged} onPage={paged.setPage} />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
