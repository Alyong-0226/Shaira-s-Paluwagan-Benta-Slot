"use client";

import { AlertTriangle, Archive, ArchiveRestore, Download, FileJson, FileSpreadsheet, FileText, KeyRound, UserCog } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ui/modal";
import { Button, Callout, Card, CardHeader, EmptyState, Field, Input, SearchInput, Table, Td, Th, Tr } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { backupName, buildSheets, saveBlob, toCsvZip, toJsonBackup, toXlsx } from "@/lib/export";
import { formatDate, formatPeso } from "@/lib/format";
import { useData, useStore } from "@/lib/store";
import type { Group } from "@/lib/types";

/** Settings: Admin Profile, Archived Groups, Export Data (Backup). */
export default function SettingsPage() {
  const data = useData();
  const store = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const s = data?.db.settings;
  /* eslint-disable react-hooks/set-state-in-effect -- follow saved values */
  useEffect(() => {
    if (!s) return;
    setName(s.adminName);
    setEmail(s.adminEmail);
  }, [s?.adminName, s?.adminEmail]); // eslint-disable-line react-hooks/exhaustive-deps
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!data || !s) return <PageSkeleton cards={0} cols={3} />;

  const profileDirty = name.trim() !== s.adminName || email.trim() !== s.adminEmail;
  const pwTouched = !!(pw.current || pw.next || pw.confirm);
  const dirty = profileDirty || pwTouched;

  function validate() {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = "Enter a valid email address.";
    if (pwTouched) {
      if (!pw.current) e.current = "Enter your current password.";
      if (pw.next.length < 8) e.next = "At least 8 characters.";
      else if (!/[A-Za-z]/.test(pw.next) || !/\d/.test(pw.next)) e.next = "Use both letters and numbers.";
      if (pw.confirm !== pw.next) e.confirm = "The new passwords do not match.";
    }
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function save() {
    if (!validate() || !data) return;
    setBusy(true);
    setServerError(null);
    if (pwTouched) {
      const r = await store.changePassword(pw.current, pw.next);
      if (!r.ok) {
        setBusy(false);
        setServerError(r.error);
        return;
      }
      setPw({ current: "", next: "", confirm: "" });
    }
    if (profileDirty) await data.actions.updateSettings({ adminName: name.trim(), adminEmail: email.trim() }, "Admin profile");
    setBusy(false);
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-medium tracking-tight sm:text-2xl">Settings</h1>
      </div>

      <Card className="max-w-3xl">
        <CardHeader title="Admin Profile" icon={UserCog} />
        <form
          className="space-y-5 p-4 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={errors.name}>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" invalid={!!errors.name} />
            </Field>
            <Field label="Email" required error={errors.email}>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" invalid={!!errors.email} />
            </Field>
          </div>

          <div className="border-t border-line pt-5">
            <p className="mb-3 flex items-center gap-2 text-[13px] font-medium text-ink">
              <KeyRound className="size-4 text-primary-700" /> Password
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Current password" calculated error={errors.current}>
                <Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} invalid={!!errors.current} />
              </Field>
              <Field label="New password" calculated error={errors.next}>
                <Input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} invalid={!!errors.next} />
              </Field>
              <Field label="Confirm new password" calculated error={errors.confirm}>
                <Input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} invalid={!!errors.confirm} />
              </Field>
            </div>
          </div>

          {serverError && (
            <Callout tone="error" icon={AlertTriangle}>
              {serverError}
            </Callout>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
            {dirty && <span className="text-xs text-amber-600">Unsaved changes</span>}
            <Button type="submit" loading={busy} loadingText="Saving…" disabled={!dirty}>
              Save
            </Button>
          </div>
        </form>
      </Card>

      <ArchivedGroups />
      <ExportData />
    </div>
  );
}

function ArchivedGroups() {
  const data = useData()!;
  const [q, setQ] = useState("");
  const [restoring, setRestoring] = useState<Group | null>(null);
  const { db, actions } = data;
  const archived = useMemo(
    () =>
      db.groups
        .filter((g) => g.archived && (!q.trim() || g.name.toLowerCase().includes(q.trim().toLowerCase())))
        .sort((a, b) => b.archived!.at.localeCompare(a.archived!.at)),
    [db.groups, q]
  );
  return (
    <Card id="archived" className="mt-5 max-w-3xl scroll-mt-20 overflow-hidden">
      <CardHeader title="Archived Groups" icon={Archive} />
      <div className="border-b border-line p-3 sm:p-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search by name" className="sm:w-72" />
      </div>
      {archived.length === 0 ? (
        <EmptyState icon={Archive} title={q.trim() ? "No archived group matches" : "No archived groups"} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Group</Th>
              <Th align="right">Members</Th>
              <Th align="right">Contribution</Th>
              <Th>Frequency</Th>
              <Th>Date archived</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {archived.map((g) => (
              <Tr key={g.id}>
                <Td>
                  <Link href={`/groups/${g.id}`} className="font-medium text-ink hover:text-primary-700">
                    {g.name}
                  </Link>
                </Td>
                <Td align="right" className="num">
                  {g.slotCount}
                </Td>
                <Td align="right">{formatPeso(g.contribution)}</Td>
                <Td>{g.frequency === "weekly" ? "Weekly" : "Monthly"}</Td>
                <Td className="whitespace-nowrap">{formatDate(g.archived!.at.slice(0, 10))}</Td>
                <Td align="right">
                  <div className="flex justify-end gap-1">
                    <Link href={`/groups/${g.id}`} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[13px] text-primary-700 hover:bg-primary-50">
                      View
                    </Link>
                    <Button size="sm" variant="secondary" icon={ArchiveRestore} onClick={() => setRestoring(g)}>
                      Restore
                    </Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <ConfirmDialog
        open={!!restoring}
        onClose={() => setRestoring(null)}
        title={`Restore ${restoring?.name ?? ""}?`}
        confirmLabel="Restore"
        loadingText="Restoring…"
        onConfirm={async () => (await actions.restoreGroup(restoring!.id)).ok}
      />
    </Card>
  );
}

function ExportData() {
  const data = useData()!;
  const { db, idx, today } = data;
  const name = backupName(today);
  const run = (kind: "xlsx" | "csv" | "json") => {
    if (kind === "json") return saveBlob(toJsonBackup(db, new Date().toISOString()), `${name}.json`);
    const sheets = buildSheets(db, idx);
    if (kind === "xlsx") saveBlob(toXlsx(sheets), `${name}.xlsx`);
    else saveBlob(toCsvZip(sheets), `${name}-CSV.zip`);
  };
  return (
    <Card className="mt-5 max-w-3xl">
      <CardHeader title="Export Data (Backup)" icon={Download} />
      <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
        <Button variant="secondary" icon={FileSpreadsheet} onClick={() => run("xlsx")}>
          Excel (.xlsx)
        </Button>
        <Button variant="secondary" icon={FileText} onClick={() => run("csv")}>
          CSV (.zip)
        </Button>
        <Button icon={FileJson} onClick={() => run("json")}>
          Full backup (.json)
        </Button>
      </div>
      <p className="num border-t border-line px-4 py-3 text-xs text-muted sm:px-5">{name}</p>
    </Card>
  );
}
