/**
 * Settings > Export Data (Backup). Everything runs in the browser:
 * - Excel (.xlsx): one workbook, one sheet per record type
 * - CSV: a .zip with one CSV file per record type
 * - Full backup (.json): the whole database, every record
 * The .xlsx and .zip files are written with a small built-in ZIP writer, so no extra library is needed.
 */
import { calcGroup, type Index } from "./domain";
import type { DB } from "./types";

type Cell = string | number;
export interface Sheet {
  name: string;
  header: string[];
  rows: Cell[][];
}

const peso = (c: number) => Math.round(c) / 100;

/** The Paluwagan data as tables: members, groups, archived groups, schedules, payments, payouts, Benta Slots, buyers, activity log. */
export function buildSheets(db: DB, idx: Index): Sheet[] {
  const person = (id?: string | null) => (id ? idx.person.get(id)?.fullName ?? "" : "");
  const group = (id?: string | null) => (id ? idx.group.get(id)?.name ?? "" : "");
  const groupRow = (g: DB["groups"][number]) => {
    const c = calcGroup(g);
    return [g.name, g.slotCount, peso(g.contribution), g.frequency === "weekly" ? "Weekly" : "Monthly", g.startDate, g.slotCount ? c.endDate : "", peso(c.payoutPerSlot), c.periods, idx.groupStatus.get(g.id) ?? ""];
  };
  const groupHeader = ["Group", "Members", "Contribution (PHP)", "Frequency", "Start date", "End date", "Payout amount (PHP)", "Payment periods", "Status"];
  const buyerIds = new Set(db.sales.filter((s) => s.buyerId).map((s) => s.buyerId!));

  return [
    {
      name: "Members",
      header: ["Full name", "Contact number", "Messenger name", "Address", "Groups", "Total paid (PHP)", "Remaining balance (PHP)", "Overdue periods", "Active", "Registered"],
      rows: db.people.map((p) => {
        const s = idx.personSummary.get(p.id)!;
        const groups = [...new Set(db.slots.filter((x) => x.holderId === p.id || x.originalMemberId === p.id).map((x) => group(x.groupId)))].join("; ");
        return [p.fullName, p.contactNumber, p.messengerName, p.address ?? "", groups, peso(s.paid), peso(s.balance), s.overdueCount, p.active ? "Yes" : "No", p.createdAt];
      }),
    },
    { name: "Groups", header: groupHeader, rows: db.groups.filter((g) => !g.archived).map(groupRow) },
    {
      name: "Archived Groups",
      header: [...groupHeader, "Date archived"],
      rows: db.groups.filter((g) => g.archived).map((g) => [...groupRow(g), g.archived!.at.slice(0, 10)]),
    },
    {
      name: "Payment Schedules",
      header: ["Member", "Group", "Position", "Period", "Due date", "Amount (PHP)", "Paid (PHP)", "Status"],
      rows: db.contributions
        .slice()
        .sort((a, b) => group(a.groupId).localeCompare(group(b.groupId)) || (idx.slot.get(a.slotId)?.position ?? 0) - (idx.slot.get(b.slotId)?.position ?? 0) || a.period - b.period)
        .map((c) => [
          person(c.payerId),
          group(c.groupId),
          idx.slot.get(c.slotId)?.position ?? "",
          `${idx.group.get(c.groupId)?.frequency === "monthly" ? "Month" : "Week"} ${c.period}`,
          c.dueDate,
          peso(c.amountDue),
          peso(Math.min(idx.paid.get(c.id) ?? 0, c.amountDue)),
          idx.cStatus.get(c.id) ?? "",
        ]),
    },
    {
      name: "Payments",
      header: ["Payment ID", "Date received", "Member", "Type", "Amount (PHP)", "Method", "Reference", "Approved by", "Voided", "Void reason"],
      rows: db.payments.map((p) => [p.id, p.dateReceived, person(p.personId), p.kind === "contribution" ? "Contribution" : "Slot purchase", peso(p.amount), p.method, p.reference ?? "", p.recordedBy, p.voided ? "Yes" : "No", p.voided?.reason ?? ""]),
    },
    {
      name: "Payouts",
      header: ["Group", "Position", "Member", "Scheduled date", "Scheduled amount (PHP)", "Status", "Released date", "Released amount (PHP)", "Method", "Reference"],
      rows: db.payouts.map((p) => {
        const s = idx.slot.get(p.slotId);
        return [group(p.groupId), s?.position ?? "", person(p.release?.recipientId ?? s?.holderId), p.scheduledDate, peso(p.scheduledAmount), idx.pStatus.get(p.id) ?? "", p.release?.date ?? "", p.release ? peso(p.release.amount) : "", p.release?.method ?? "", p.release?.reference ?? ""];
      }),
    },
    {
      name: "Benta Slots",
      header: ["Group", "Position", "Seller", "Buyer", "Selling price (PHP)", "Status", "Listed", "Transferred", "Seller paid"],
      rows: db.sales.map((x) => {
        const s = idx.slot.get(x.slotId);
        return [group(s?.groupId), s?.position ?? "", person(x.sellerId), person(x.buyerId), peso(x.price), x.status, x.listedAt, x.transferredAt ?? "", x.sellerPaid ? x.sellerPaid.date : ""];
      }),
    },
    {
      name: "Buyers",
      header: ["Buyer", "Contact number", "Slots bought", "Total paid for slots (PHP)"],
      rows: [...buyerIds].map((id) => {
        const p = idx.person.get(id);
        const bought = db.sales.filter((s) => s.buyerId === id && s.status !== "Cancelled");
        const paid = db.payments.filter((x) => x.personId === id && x.kind === "slot_purchase" && !x.voided).reduce((a, x) => a + x.amount, 0);
        return [p?.fullName ?? "", p?.contactNumber ?? "", bought.length, peso(paid)];
      }),
    },
    {
      name: "Activity Log",
      header: ["Date and time", "Category", "Member", "Group", "Amount (PHP)", "Details", "Admin"],
      rows: db.audit
        .filter((a) => a.category)
        .map((a) => [a.at.replace("T", " ").slice(0, 19), a.category ?? "", person(a.personId), group(a.groupId), a.amount !== undefined ? peso(a.amount) : "", a.summary, a.admin]),
    },
  ];
}

/* ------------------------------------------------------------ ZIP writer --- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Uncompressed ("stored") ZIP archive. */
export function zip(files: { name: string; data: string | Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, 0, true); // stored
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, p) => a + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/zip" });
}

/* ------------------------------------------------------------ formats --- */

const xmlEsc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

function colName(i: number) {
  let s = "";
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

function sheetXml(sh: Sheet) {
  const rows = [sh.header, ...sh.rows]
    .map((r, ri) => {
      const cells = r
        .map((v, ci) => {
          const ref = `${colName(ci)}${ri + 1}`;
          if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${ri === 0 ? ' s="1"' : ""}><v>${v}</v></c>`;
          return `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlEsc(String(v))}</t></is></c>`;
        })
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  const cols = sh.header.map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(40, Math.max(12, h.length + 4))}" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
}

/** Excel workbook (.xlsx), one sheet per table. */
export function toXlsx(sheets: Sheet[]): Blob {
  const names = sheets.map((s) => s.name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31));
  const files = [
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("")}</Types>`,
    },
    {
      name: "_rels/.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
        .map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: "xl/styles.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) })),
  ];
  return new Blob([zip(files)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function csv(sh: Sheet) {
  const esc = (v: Cell) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // avoid spreadsheet formula injection
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [sh.header, ...sh.rows].map((r) => r.map(esc).join(",")).join("\r\n");
}

/** A .zip with one CSV file per table. */
export function toCsvZip(sheets: Sheet[]): Blob {
  return zip(sheets.map((s) => ({ name: `${s.name.replace(/\s+/g, "-")}.csv`, data: csv(s) })));
}

/** Full backup: every record, exactly as stored. */
export function toJsonBackup(db: DB, exportedAt: string): Blob {
  return new Blob([JSON.stringify({ app: "Shaira's Paluwagan and Benta Slot", version: 1, exportedAt, data: db }, null, 2)], { type: "application/json" });
}

export function backupName(today: string) {
  return `Shairas-Paluwagan-Backup-${today}`;
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
