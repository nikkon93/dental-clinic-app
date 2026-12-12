import React, { useEffect, useRef, useState } from "react";
import {
	UserPlus,
	Search,
	Trash2,
	Stethoscope,
	Edit3,
	Save,
	X,
	AlertTriangle,
	Phone,
	Smartphone,
	MapPin,
	Calendar,
	FileText,
	HeartPulse,
	PlusCircle,
	Clock,
	Euro,
	CheckCircle2,
	Wallet,
	CalendarClock,
	ScanLine,
	ExternalLink,
	Link2,
	ClipboardList,
	UserCheck,
	LogOut,
	Lock,
	Upload,
	ChevronLeft,
	ChevronRight
} from "lucide-react";
import {
	collection,
	addDoc,
	updateDoc,
	deleteDoc,
	doc,
	onSnapshot,
	query,
	orderBy,
	writeBatch
} from "firebase/firestore";
import {
	onAuthStateChanged,
	signInWithEmailAndPassword,
	signOut
} from "firebase/auth";
import { db, auth } from "./firebase.js";

const TREATMENT_PRESETS = [
	"Έλεγχος / Διάγνωση",
	"Καθαρισμός & Στίλβωση",
	"Έμφραξη Σύνθετης Ρητίνης",
	"Ενδοδοντική Θεραπεία (Απονεύρωση)",
	"Εξαγωγή Δοντιού",
	"Προσθετική / Στεφάνη",
	"Εμφύτευμα",
	"Λεύκανση"
];

const XRAY_TYPES = [
	"Πανοραμική",
	"Οπισθοφατνιακή",
	"Ακρορριζική",
	"CBCT"
];

const CLINIC_HOURS = {
	startHour: 8,
	startMinute: 30,
	endHour: 20,
	endMinute: 30,
	stepMinutes: 30
};

const GREEK_WEEKDAYS = [
	"Κυρ",
	"Δευ",
	"Τρί",
	"Τετ",
	"Πέμ",
	"Παρ",
	"Σάβ"
];

const IMPORT_BATCH_SIZE = 100;
const ROLE_STORAGE_KEY = "dentalClinicActiveRole";

function toUpperClean(val) {
	return String(val || "").toLocaleUpperCase("el-GR");
}

function toIsoDateFromParts(year, month, day) {
	return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isoDateToDdMmYyyy(isoDate) {
	if (!isoDate) return "";
	const clean = String(isoDate).slice(0, 10);
	const parts = clean.split("-");
	if (parts.length !== 3) return String(isoDate);
	const [yyyy, mm, dd] = parts;
	if (!yyyy || !mm || !dd) return String(isoDate);
	return `${dd}-${mm}-${yyyy}`;
}

function ddMmYyyyToIsoDate(ddMmYyyy) {
	const trimmed = String(ddMmYyyy || "").trim();
	const match = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
	if (!match) return null;

	const day = Number(match[1]);
	const month = Number(match[2]);
	const year = Number(match[3]);

	if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
		return null;
	}

	const checkDate = new Date(year, month - 1, day);
	if (
		checkDate.getFullYear() !== year ||
		checkDate.getMonth() !== month - 1 ||
		checkDate.getDate() !== day
	) {
		return null;
	}

	return toIsoDateFromParts(year, month, day);
}

function normalizeTimeToHHMM(rawTime) {
	const trimmed = String(rawTime || "").trim();
	const match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
	if (!match) return "09:00";
	const hours = Math.min(23, Math.max(0, Number(match[1])));
	const minutes = Math.min(59, Math.max(0, Number(match[2])));
	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatDateGreek(dateStr) {
	if (!dateStr) return "";
	const trimmed = String(dateStr).trim();
	if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(trimmed)) {
		const iso = ddMmYyyyToIsoDate(trimmed);
		return iso ? isoDateToDdMmYyyy(iso) : trimmed;
	}
	return isoDateToDdMmYyyy(trimmed.slice(0, 10));
}

function formatDateTimeGreek(dateTimeStr) {
	if (!dateTimeStr) return "Χωρίς ημερομηνία";
	const str = String(dateTimeStr).trim();
	const [datePart, timePart] = str.includes("T") ? str.split("T") : str.split(" ");
	const formattedDate = formatDateGreek(datePart);
	const cleanTime = timePart ? normalizeTimeToHHMM(timePart.slice(0, 5)) : "";
	return cleanTime ? `${formattedDate} ${cleanTime}` : formattedDate;
}

function normalizeHttpUrl(rawUrl) {
	const trimmed = String(rawUrl || "").trim();
	if (!trimmed) return "";
	return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function getLocalNowInputValue() {
	const now = new Date();
	const datePart = toIsoDateFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
	const hours = String(now.getHours()).padStart(2, "0");
	const minutes = String(now.getMinutes()).padStart(2, "0");
	return `${datePart}T${hours}:${minutes}`;
}

function getLocalTodayString() {
	const now = new Date();
	return toIsoDateFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function addDaysToIsoDate(isoDate, offsetDays) {
	const parts = String(isoDate || getLocalTodayString()).slice(0, 10).split("-");
	const y = Number(parts[0]);
	const m = Number(parts[1]) - 1;
	const d = Number(parts[2]) + offsetDays;
	const dt = new Date(y, m, d);
	return toIsoDateFromParts(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

function getWeekdayLabelGreek(isoDate) {
	const parts = String(isoDate).slice(0, 10).split("-");
	if (parts.length !== 3) return "";
	const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
	return GREEK_WEEKDAYS[dt.getDay()] || "";
}

function parseMinutesFromDateTime(dateTimeStr) {
	if (!dateTimeStr) return null;
	const str = String(dateTimeStr);
	const timePart = str.includes("T") ? str.split("T")[1] : str.split(" ")[1];
	if (!timePart) return null;
	const [hh, mm] = timePart.split(":");
	const h = Number(hh);
	const m = Number(mm);
	if (Number.isNaN(h) || Number.isNaN(m)) return null;
	return h * 60 + m;
}

function formatMinutesToHHMM(totalMinutes) {
	const h = Math.floor(totalMinutes / 60);
	const m = totalMinutes % 60;
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getPatientBalance(patient) {
	const visitsList = Array.isArray(patient?.visits) ? patient.visits : [];
	return visitsList.reduce(
		(acc, v) => acc + ((Number(v.cost) || 0) - (Number(v.paid) || 0)),
		0
	);
}

// ---------------------------------------------------------------------------
// Ημερολόγιο ραντεβού, γρήγορο ραντεβού & είσπραξη — βοηθητικές συναρτήσεις
// ---------------------------------------------------------------------------
const DAY_START_MIN = CLINIC_HOURS.startHour * 60 + CLINIC_HOURS.startMinute;
const DAY_END_MIN = CLINIC_HOURS.endHour * 60 + CLINIC_HOURS.endMinute;
const CAL_PX_PER_MIN = 1.6;
const CAL_GUTTER_PX = 54;
const APPOINTMENT_DURATIONS = [15, 30, 45, 60, 90, 120];
const QUICK_REASONS = [
	"Έλεγχος",
	"Καθαρισμός",
	"Έμφραξη",
	"Απονεύρωση",
	"Εξαγωγή",
	"Επανεξέταση",
	"Έκτακτο / Πόνος"
];
const PAYMENT_METHODS = ["Μετρητά", "Κάρτα", "Έμβασμα"];

const warnBoxStyle = {
	padding: "8px 10px",
	borderRadius: "6px",
	backgroundColor: "#fffbeb",
	border: "1px solid #fde68a",
	color: "#92400e",
	fontSize: "12px"
};

const errorBoxStyle = {
	padding: "8px 10px",
	borderRadius: "6px",
	backgroundColor: "#fef2f2",
	border: "1px solid #fecaca",
	color: "#b91c1c",
	fontSize: "13px"
};

function chipStyle(active) {
	return {
		padding: "5px 10px",
		borderRadius: "999px",
		fontSize: "12px",
		fontWeight: "600",
		cursor: "pointer",
		border: active ? "1px solid #0284c7" : "1px solid #cbd5e1",
		backgroundColor: active ? "#0284c7" : "#fff",
		color: active ? "#fff" : "#0f172a"
	};
}

function makeId() {
	return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function foldText(value) {
	return String(value || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/ς/g, "σ");
}

function hhmmToMinutes(raw) {
	const match = String(raw || "").trim().match(/^(\d{1,2}):(\d{2})$/);
	if (!match) return null;
	const h = Number(match[1]);
	const m = Number(match[2]);
	if (h > 23 || m > 59) return null;
	return h * 60 + m;
}

function makeQuickForm({ date, time, patientId }) {
	return {
		patientId: patientId || null,
		patientQuery: "",
		newPatientMode: false,
		newName: "",
		newPhone: "",
		date: date || getLocalTodayString(),
		time: time || "",
		duration: CLINIC_HOURS.stepMinutes,
		reason: "",
		notes: ""
	};
}

function getApptDuration(appt) {
	const d = Number(appt?.duration);
	return Number.isFinite(d) && d > 0 ? d : CLINIC_HOURS.stepMinutes;
}

// Επιστρέφει τα ραντεβού που επικαλύπτονται με το διάστημα [startMin, startMin + durationMin)
function findApptConflicts(dayAppointments, startMin, durationMin, ignoreVisitId) {
	if (startMin === null || startMin === undefined) return [];
	const endMin = startMin + durationMin;
	return dayAppointments.filter((a) => {
		if (ignoreVisitId && a.id === ignoreVisitId) return false;
		const s = parseMinutesFromDateTime(a.date);
		if (s === null) return false;
		return s < endMin && startMin < s + getApptDuration(a);
	});
}

// Ώρες έναρξης της ημέρας, με ένδειξη αν χωράει ολόκληρη η διάρκεια χωρίς επικάλυψη
function buildQuickSlots(dayAppointments, durationMin) {
	const slots = [];
	for (let m = DAY_START_MIN; m <= DAY_END_MIN; m += CLINIC_HOURS.stepMinutes) {
		slots.push({
			minutes: m,
			label: formatMinutesToHHMM(m),
			free: findApptConflicts(dayAppointments, m, durationMin).length === 0
		});
	}
	return slots;
}

// Τοποθέτηση ραντεβού σε στήλες ώστε όσα επικαλύπτονται να εμφανίζονται δίπλα-δίπλα
function layoutDayBlocks(dayAppointments) {
	const items = dayAppointments
		.map((a) => {
			const start = parseMinutesFromDateTime(a.date);
			return start === null ? null : { appt: a, start, end: start + getApptDuration(a) };
		})
		.filter(Boolean)
		.sort((x, y) => x.start - y.start || x.end - y.end);

	const result = [];
	let cluster = [];
	let clusterEnd = -1;

	function flush() {
		if (cluster.length === 0) return;
		const colEnds = [];
		cluster.forEach((it) => {
			let col = colEnds.findIndex((endMin) => endMin <= it.start);
			if (col === -1) {
				col = colEnds.length;
				colEnds.push(it.end);
			} else {
				colEnds[col] = it.end;
			}
			it.col = col;
		});
		cluster.forEach((it) => {
			it.cols = colEnds.length;
		});
		result.push(...cluster);
		cluster = [];
		clusterEnd = -1;
	}

	items.forEach((it) => {
		if (cluster.length > 0 && it.start >= clusterEnd) flush();
		cluster.push(it);
		clusterEnd = Math.max(clusterEnd, it.end);
	});
	flush();

	return result;
}

// --- Οικονομικά ---

function parseAmountInput(raw) {
	const n = Number(String(raw ?? "").trim().replace(",", "."));
	return Number.isFinite(n) ? n : NaN;
}

function toCents(value) {
	return Math.round((Number(value) || 0) * 100);
}

// Ανοιχτές χρεώσεις, από την παλαιότερη στη νεότερη
function getOpenCharges(patient) {
	const list = Array.isArray(patient?.visits) ? patient.visits : [];
	return list
		.map((v) => ({ visit: v, dueCents: toCents(v.cost) - toCents(v.paid) }))
		.filter((x) => x.dueCents > 0)
		.sort((a, b) => String(a.visit.date || "").localeCompare(String(b.visit.date || "")));
}

// Κατανομή ποσού είσπραξης στις ανοιχτές χρεώσεις (πρώτα η παλαιότερη)
function allocatePayment(patient, amountCents) {
	let left = amountCents;
	const result = [];
	getOpenCharges(patient).forEach(({ visit, dueCents }) => {
		if (left <= 0) return;
		const takeCents = Math.min(left, dueCents);
		result.push({ visit, takeCents, remainingCents: dueCents - takeCents });
		left -= takeCents;
	});
	return result;
}

function getOldestDebtDate(patient) {
	const first = getOpenCharges(patient)[0];
	return first ? String(first.visit.date || "").slice(0, 10) : "";
}

function daysBetweenIso(fromIso, toIso) {
	const f = String(fromIso || "").slice(0, 10).split("-").map(Number);
	const t = String(toIso || "").slice(0, 10).split("-").map(Number);
	if (f.length !== 3 || t.length !== 3 || f.some(Number.isNaN) || t.some(Number.isNaN)) {
		return null;
	}
	return Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(f[0], f[1] - 1, f[2])) / 86400000);
}

// Ιστορικό πληρωμών: ομαδοποιεί τις επιμέρους κατανομές της ίδιας είσπραξης.
// Ό,τι έχει εισπραχθεί πριν υπάρξει η καταγραφή πληρωμών εμφανίζεται ως "legacy".
function getPaymentHistory(patient) {
	const visits = Array.isArray(patient?.visits) ? patient.visits : [];
	const groups = {};
	let legacyCents = 0;

	visits.forEach((v) => {
		const payments = Array.isArray(v.payments) ? v.payments : [];
		const recordedCents = payments.reduce((s, p) => s + toCents(p.amount), 0);
		const extra = toCents(v.paid) - recordedCents;
		if (extra > 0) legacyCents += extra;

		payments.forEach((p) => {
			const key = p.batchId || p.id;
			if (!groups[key]) {
				groups[key] = {
					key,
					date: p.date || "",
					method: p.method || "",
					note: p.note || "",
					amountCents: 0,
					items: []
				};
			}
			groups[key].amountCents += toCents(p.amount);
			groups[key].items.push(v.treatment || "Ραντεβού");
		});
	});

	const list = Object.values(groups)
		.map((g) => ({
			key: g.key,
			date: g.date,
			method: g.method,
			note: g.note,
			amount: g.amountCents / 100,
			items: Array.from(new Set(g.items))
		}))
		.sort((a, b) => String(b.date).localeCompare(String(a.date)));

	return { list, legacy: legacyCents / 100 };
}

// --- Εκτύπωση (βεβαίωση είσπραξης & κατάσταση λογαριασμού) ---

function escapeHtml(value) {
	return String(value ?? "").replace(/[&<>"']/g, (c) => ({
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		'"': "&quot;",
		"'": "&#39;"
	}[c]));
}

const PRINT_STYLES =
	"body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:32px;font-size:14px}" +
	"h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 8px}" +
	".muted{color:#64748b;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:6px}" +
	"th,td{border-bottom:1px solid #e2e8f0;padding:6px 8px;text-align:left;font-size:13px}" +
	"th{background:#f8fafc}td.num,th.num{text-align:right;white-space:nowrap}" +
	".total td{font-weight:700;border-top:2px solid #0f172a}" +
	".box{border:1px solid #cbd5e1;border-radius:8px;padding:12px 14px;margin-top:12px;line-height:1.7}" +
	".note{margin-top:28px;font-size:11px;color:#64748b}@media print{body{margin:16mm}}";

function openPrintWindow(title, bodyHtml) {
	const w = window.open("", "_blank");
	if (!w) {
		window.alert(
			"Το πρόγραμμα περιήγησης μπλόκαρε το παράθυρο εκτύπωσης. Επιτρέψτε τα αναδυόμενα παράθυρα για αυτή τη σελίδα και δοκιμάστε ξανά."
		);
		return;
	}
	w.document.open();
	w.document.write(
		`<!doctype html><html lang="el"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${PRINT_STYLES}</style></head><body>${bodyHtml}</body></html>`
	);
	w.document.close();
	w.focus();
	setTimeout(() => {
		try {
			w.print();
		} catch {
			// Αγνόηση σφάλματος εκτύπωσης
		}
	}, 300);
}

function printPaymentReceipt(patient, entry) {
	const body = `
<h1>Οδοντιατρείο</h1>
<div class="muted">Βεβαίωση είσπραξης</div>
<div class="box">
	<div><strong>Ασθενής:</strong> ${escapeHtml(toUpperClean(patient.fullName))}</div>
	<div><strong>Ημερομηνία:</strong> ${escapeHtml(formatDateTimeGreek(entry.date))}</div>
	<div><strong>Τρόπος πληρωμής:</strong> ${escapeHtml(entry.method || "—")}</div>
	<div><strong>Αφορά:</strong> ${escapeHtml((entry.items || []).join(", ") || "—")}</div>
	${entry.note ? `<div><strong>Σημείωση:</strong> ${escapeHtml(entry.note)}</div>` : ""}
	<div style="font-size:20px;margin-top:10px"><strong>Ποσό: ${entry.amount.toFixed(2)} €</strong></div>
</div>
<div class="note">Το παρόν έχει ενημερωτικό χαρακτήρα και δεν αποτελεί φορολογικό παραστατικό (απόδειξη / τιμολόγιο).</div>`;
	openPrintWindow(`Βεβαίωση είσπραξης - ${patient.fullName || ""}`, body);
}

function printPatientStatement(patient) {
	const visits = (Array.isArray(patient.visits) ? [...patient.visits] : [])
		.filter((v) => (Number(v.cost) || 0) > 0 || (Number(v.paid) || 0) > 0)
		.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

	const totalCost = visits.reduce((s, v) => s + (Number(v.cost) || 0), 0);
	const totalPaid = visits.reduce((s, v) => s + (Number(v.paid) || 0), 0);

	const rows = visits
		.map((v) => {
			const cost = Number(v.cost) || 0;
			const paid = Number(v.paid) || 0;
			return `<tr><td>${escapeHtml(formatDateTimeGreek(v.date))}</td><td>${escapeHtml(v.treatment || "")}${
				v.tooth ? ` (δόντι ${escapeHtml(v.tooth)})` : ""
			}</td><td class="num">${cost.toFixed(2)} €</td><td class="num">${paid.toFixed(2)} €</td><td class="num">${(cost - paid).toFixed(2)} €</td></tr>`;
		})
		.join("");

	const history = getPaymentHistory(patient);
	const payRows = history.list
		.map(
			(e) =>
				`<tr><td>${escapeHtml(formatDateTimeGreek(e.date))}</td><td>${escapeHtml(e.method || "—")}</td><td>${escapeHtml(
					e.items.join(", ")
				)}</td><td class="num">${e.amount.toFixed(2)} €</td></tr>`
		)
		.join("");

	const body = `
<h1>Οδοντιατρείο — Κατάσταση λογαριασμού</h1>
<div class="muted">Έκδοση: ${escapeHtml(formatDateGreek(getLocalTodayString()))}</div>
<div class="box"><strong>${escapeHtml(toUpperClean(patient.fullName))}</strong></div>
<h2>Χρεώσεις & πληρωμές ανά πράξη</h2>
<table>
	<thead><tr><th>Ημερομηνία</th><th>Πράξη</th><th class="num">Χρέωση</th><th class="num">Πληρώθηκε</th><th class="num">Υπόλοιπο</th></tr></thead>
	<tbody>${rows || '<tr><td colspan="5">Δεν υπάρχουν χρεώσεις.</td></tr>'}
	<tr class="total"><td colspan="2">Σύνολο</td><td class="num">${totalCost.toFixed(2)} €</td><td class="num">${totalPaid.toFixed(2)} €</td><td class="num">${(totalCost - totalPaid).toFixed(2)} €</td></tr></tbody>
</table>
${
	payRows
		? `<h2>Ιστορικό πληρωμών</h2><table><thead><tr><th>Ημερομηνία</th><th>Τρόπος</th><th>Αφορά</th><th class="num">Ποσό</th></tr></thead><tbody>${payRows}</tbody></table>`
		: ""
}
${
	history.legacy > 0
		? `<div class="muted" style="margin-top:8px">Συμπεριλαμβάνονται ${history.legacy.toFixed(2)} € από παλαιότερες καταχωρήσεις χωρίς αναλυτική ημερομηνία πληρωμής.</div>`
		: ""
}
<div class="note">Το παρόν έχει ενημερωτικό χαρακτήρα και δεν αποτελεί φορολογικό παραστατικό.</div>`;
	openPrintWindow(`Κατάσταση λογαριασμού - ${patient.fullName || ""}`, body);
}

function buildDailyTimeSlots(dayAppointments) {
	const step = CLINIC_HOURS.stepMinutes;

	const intervals = dayAppointments
		.map((a) => {
			const start = parseMinutesFromDateTime(a.date);
			return start === null ? null : { start, end: start + getApptDuration(a) };
		})
		.filter(Boolean);

	const slots = [];
	for (let mins = DAY_START_MIN; mins <= DAY_END_MIN; mins += step) {
		const isBusy = intervals.some((iv) => iv.start < mins + step && mins < iv.end);
		slots.push({
			minutes: mins,
			label: formatMinutesToHHMM(mins),
			isBusy
		});
	}
	return slots;
}


function detectDelimiter(text) {
	const firstLine = String(text || "").split(/\r?\n/)[0] || "";
	const commas = (firstLine.match(/,/g) || []).length;
	const semis = (firstLine.match(/;/g) || []).length;
	const tabs = (firstLine.match(/\t/g) || []).length;
	if (tabs >= commas && tabs >= semis && tabs > 0) return "\t";
	if (semis > commas) return ";";
	return ",";
}

function parseCsvRows(csvText) {
	const text = String(csvText || "").replace(/^\uFEFF/, "");
	const delimiter = detectDelimiter(text);
	const rows = [];
	let currentRow = [];
	let currentField = "";
	let inQuotes = false;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		const next = text[i + 1];

		if (ch === '"') {
			if (inQuotes && next === '"') {
				currentField += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === delimiter && !inQuotes) {
			currentRow.push(currentField);
			currentField = "";
		} else if ((ch === "\n" || ch === "\r") && !inQuotes) {
			if (ch === "\r" && next === "\n") {
				i++;
			}
			currentRow.push(currentField);
			if (currentRow.some((cell) => String(cell).trim() !== "")) {
				rows.push(currentRow);
			}
			currentRow = [];
			currentField = "";
		} else {
			currentField += ch;
		}
	}

	if (currentField.length > 0 || currentRow.length > 0) {
		currentRow.push(currentField);
		if (currentRow.some((cell) => String(cell).trim() !== "")) {
			rows.push(currentRow);
		}
	}

	return rows;
}

function splitPhoneAndExtra(rawValue) {
	const cleaned = String(rawValue || "").trim();
	if (!cleaned) return { phone: "", extra: "" };

	const match = cleaned.match(/^(\+?\d[\d\s\-/()]{4,})\s*(.*)$/);
	if (match) {
		const phone = match[1].trim();
		const extra = match[2].trim();
		return { phone, extra };
	}

	return { phone: "", extra: cleaned };
}

function mapCsvToPatients(csvText) {
	const rows = parseCsvRows(csvText);
	if (rows.length === 0) return [];

	const rawHeaders = rows[0].map((h) => String(h || "").trim().toUpperCase());
	const hasHeader = rawHeaders.some((h) =>
		["SURNAME_NAME", "ADDRES", "ADDRESS", "MOBILE", "HOME_NUMBER", "COMMENTS"].includes(h)
	);

	const idxName = hasHeader ? rawHeaders.indexOf("SURNAME_NAME") : 0;
	const idxAddr = hasHeader
		? rawHeaders.indexOf("ADDRES") !== -1
			? rawHeaders.indexOf("ADDRES")
			: rawHeaders.indexOf("ADDRESS")
		: 1;
	const idxMobile = hasHeader ? rawHeaders.indexOf("MOBILE") : 2;
	const idxHome = hasHeader ? rawHeaders.indexOf("HOME_NUMBER") : 3;
	const idxComments = hasHeader ? rawHeaders.indexOf("COMMENTS") : 4;

	const dataRows = hasHeader ? rows.slice(1) : rows;
	const baseTime = Date.now();

	return dataRows
		.map((cols, index) => {
			const fullName = toUpperClean(cols[idxName >= 0 ? idxName : 0]).trim();
			if (!fullName) return null;

			const address = toUpperClean(cols[idxAddr >= 0 ? idxAddr : 1]).trim();
			const rawMobile = cols[idxMobile >= 0 ? idxMobile : 2] || "";
			const rawHome = cols[idxHome >= 0 ? idxHome : 3] || "";
			const rawComments = String(cols[idxComments >= 0 ? idxComments : 4] || "").trim();

			const mobileParsed = splitPhoneAndExtra(rawMobile);
			const homeParsed = splitPhoneAndExtra(rawHome);

			let mobilePhone = mobileParsed.phone;
			let homePhone = homeParsed.phone;

			const compactMobileDigits = mobilePhone.replace(/\D/g, "");
			const compactHomeDigits = homePhone.replace(/\D/g, "");
			if (!mobilePhone && compactHomeDigits.startsWith("69")) {
				mobilePhone = homePhone;
				homePhone = "";
			} else if (
				mobilePhone &&
				homePhone &&
				!compactMobileDigits.startsWith("69") &&
				compactHomeDigits.startsWith("69")
			) {
				const temp = mobilePhone;
				mobilePhone = homePhone;
				homePhone = temp;
			}

			const noteParts = [];
			if (rawComments) noteParts.push(rawComments);
			if (mobileParsed.extra) noteParts.push(`Σημ. κινητού: ${mobileParsed.extra}`);
			if (homeParsed.extra) noteParts.push(`Σημ. σταθερού: ${homeParsed.extra}`);

			return {
				fullName,
				mobilePhone,
				homePhone,
				phone: mobilePhone || homePhone,
				address,
				birthDate: "",
				allergies: "",
				medicalHistory: "",
				notes: noteParts.join("\n"),
				doctorNotes: "",
				visits: [],
				xrayImages: [],
				createdAt: baseTime - index
			};
		})
		.filter(Boolean);
}

function getAuthErrorMessage(error) {
	const code = error?.code || "";
	if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
		return "Λάθος email ή κωδικός πρόσβασης.";
	}
	if (code === "auth/invalid-email") {
		return "Μη έγκυρη μορφή email.";
	}
	if (code === "auth/too-many-requests") {
		return "Πολλές αποτυχημένες προσπάθειες. Δοκιμάστε ξανά σε λίγο.";
	}
	return "Αποτυχία σύνδεσης. Ελέγξτε τα στοιχεία σας.";
}

export default function App() {
	// Κατάσταση αυθεντικοποίησης
	const [user, setUser] = useState(null);
	const [authLoading, setAuthLoading] = useState(true);
	const [loginEmail, setLoginEmail] = useState("");
	const [loginPassword, setLoginPassword] = useState("");
	const [loginError, setLoginError] = useState("");
	const [submittingLogin, setSubmittingLogin] = useState(false);

	// Ρόλος προβολής ανά συσκευή ("reception" | "doctor")
	const [role, setRole] = useState(() => {
		try {
			const saved = window.localStorage.getItem(ROLE_STORAGE_KEY);
			return saved === "doctor" ? "doctor" : "reception";
		} catch {
			return "reception";
		}
	});

	const [patients, setPatients] = useState([]);
	const [loading, setLoading] = useState(false);
	const [search, setSearch] = useState("");
	const [onlyWithBalance, setOnlyWithBalance] = useState(false);
	const [agendaTab, setAgendaTab] = useState("today");
	const [weekAnchor, setWeekAnchor] = useState("today");

	// Εισαγωγή CSV σε παρτίδες
	const [stagedCsvPatients, setStagedCsvPatients] = useState([]);
	const [csvFileName, setCsvFileName] = useState("");
	const [importingCsv, setImportingCsv] = useState(false);
	const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
	const [importMessage, setImportMessage] = useState("");

	// Κατάσταση φόρμας νέου ασθενή
	const [fullName, setFullName] = useState("");
	const [mobilePhone, setMobilePhone] = useState("");
	const [homePhone, setHomePhone] = useState("");
	const [address, setAddress] = useState("");
	const [birthDate, setBirthDate] = useState("");
	const [allergies, setAllergies] = useState("");
	const [medicalHistory, setMedicalHistory] = useState("");
	const [notes, setNotes] = useState("");
	const [doctorNotes, setDoctorNotes] = useState("");

	// Κατάσταση επιλεγμένης καρτέλας & επεξεργασίας στοιχείων ασθενή
	const [selectedId, setSelectedId] = useState(null);
	const [isEditing, setIsEditing] = useState(false);
	const [editForm, setEditForm] = useState({
		fullName: "",
		mobilePhone: "",
		homePhone: "",
		address: "",
		birthDate: "",
		allergies: "",
		medicalHistory: "",
		notes: "",
		doctorNotes: ""
	});

	// Κατάσταση νέου ραντεβού / θεραπείας / χρέωσης (εσωτερικά YYYY-MM-DDTHH:mm, ορατά dd-mm-yyyy & 24ωρη HH:mm)
	const [visitDate, setVisitDate] = useState(() => getLocalNowInputValue());
	const [visitDateInput, setVisitDateInput] = useState(() =>
		isoDateToDdMmYyyy(getLocalNowInputValue().slice(0, 10))
	);
	const [visitTimeInput, setVisitTimeInput] = useState(() =>
		getLocalNowInputValue().slice(11, 16)
	);
	const [treatment, setTreatment] = useState("");
	const [tooth, setTooth] = useState("");
	const [status, setStatus] = useState("Προγραμματισμένο");
	const [cost, setCost] = useState("");
	const [paid, setPaid] = useState("");
	const [visitNotes, setVisitNotes] = useState("");

	// Κατάσταση επεξεργασίας υπάρχουσας εγγραφής χρέωσης / πίστωσης
	const [editingVisitId, setEditingVisitId] = useState(null);
	const [visitEditForm, setVisitEditForm] = useState({
		date: "",
		dateInput: "",
		timeInput: "",
		treatment: "",
		tooth: "",
		status: "Προγραμματισμένο",
		cost: "0",
		paid: "0",
		notes: ""
	});

	// Κατάσταση νέας ακτινογραφίας ασθενή
	const [xrayType, setXrayType] = useState("Πανοραμική");
	const [xrayTooth, setXrayTooth] = useState("");
	const [xrayDate, setXrayDate] = useState(() => getLocalTodayString());
	const [xrayUrl, setXrayUrl] = useState("");
	const [xrayNotes, setXrayNotes] = useState("");

	// Κατάσταση επεξεργασίας υπάρχουσας ακτινογραφίας
	const [editingXrayId, setEditingXrayId] = useState(null);
	const [xrayEditForm, setXrayEditForm] = useState({
		type: "Πανοραμική",
		tooth: "",
		date: "",
		url: "",
		notes: ""
	});

	// Ημερολόγιο, γρήγορο ραντεβού & είσπραξη
	const [agendaView, setAgendaView] = useState("day");
	const [calendarDate, setCalendarDate] = useState(() => getLocalTodayString());
	const [nowMinutes, setNowMinutes] = useState(() => {
		const d = new Date();
		return d.getHours() * 60 + d.getMinutes();
	});
	const [apptModalOpen, setApptModalOpen] = useState(false);
	const [qa, setQa] = useState(() => makeQuickForm({}));
	const [apptDetail, setApptDetail] = useState(null);
	const [detailForm, setDetailForm] = useState({ date: "", time: "", duration: CLINIC_HOURS.stepMinutes });
	const [paymentModal, setPaymentModal] = useState(null);
	const [payForm, setPayForm] = useState({ amount: "", method: PAYMENT_METHODS[0], note: "" });
	const [debtSort, setDebtSort] = useState("amount");
	const [toast, setToast] = useState(null);
	const [modalBusy, setModalBusy] = useState(false);
	const [modalError, setModalError] = useState("");
	const calScrollRef = useRef(null);

	useEffect(() => {
		const id = setInterval(() => {
			const d = new Date();
			setNowMinutes(d.getHours() * 60 + d.getMinutes());
		}, 60000);
		return () => clearInterval(id);
	}, []);

	useEffect(() => {
		if (!toast) return undefined;
		const id = setTimeout(() => setToast(null), 4500);
		return () => clearTimeout(id);
	}, [toast]);

	useEffect(() => {
		if (!apptModalOpen && !apptDetail && !paymentModal) return undefined;
		function onKeyDown(e) {
			if (e.key === "Escape") {
				setApptModalOpen(false);
				setApptDetail(null);
				setPaymentModal(null);
				setModalError("");
			}
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [apptModalOpen, apptDetail, paymentModal]);

	useEffect(() => {
		if (!user) {
			setApptModalOpen(false);
			setApptDetail(null);
			setPaymentModal(null);
			setModalError("");
		}
	}, [user]);

	useEffect(() => {
		const el = calScrollRef.current;
		if (!el) return;
		const d = new Date();
		const target = calendarDate === getLocalTodayString() ? d.getHours() * 60 + d.getMinutes() : DAY_START_MIN + 60;
		el.scrollTop = Math.max(0, (target - DAY_START_MIN - 60) * CAL_PX_PER_MIN);
	}, [agendaView, calendarDate, user, role]);

	useEffect(() => {
		const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
			setUser(currentUser);
			setAuthLoading(false);
			if (!currentUser) {
				setPatients([]);
				setSelectedId(null);
				setIsEditing(false);
				setEditingVisitId(null);
				setEditingXrayId(null);
			}
		});

		return () => unsubscribeAuth();
	}, []);

	useEffect(() => {
		try {
			window.localStorage.setItem(ROLE_STORAGE_KEY, role);
		} catch {
			// Αγνόηση σφάλματος αποθήκευσης σε περιορισμένο περιβάλλον
		}
		setIsEditing(false);
		setEditingVisitId(null);
		setEditingXrayId(null);
	}, [role]);

	useEffect(() => {
		const parts = String(visitDate || "").split("T");
		if (parts[0]) {
			setVisitDateInput(isoDateToDdMmYyyy(parts[0]));
		}
		if (parts[1]) {
			setVisitTimeInput(normalizeTimeToHHMM(parts[1].slice(0, 5)));
		}
	}, [visitDate]);

	useEffect(() => {
		if (!user) {
			setLoading(false);
			return;
		}

		setLoading(true);
		const q = query(collection(db, "patients"), orderBy("createdAt", "desc"));
		const unsubscribe = onSnapshot(
			q,
			(snapshot) => {
				const rows = snapshot.docs.map((item) => ({
					id: item.id,
					...item.data()
				}));
				setPatients(rows);
				setLoading(false);
			},
			() => {
				setLoading(false);
			}
		);

		return () => unsubscribe();
	}, [user]);

	async function handleLogin(e) {
		e.preventDefault();
		setLoginError("");
		setSubmittingLogin(true);
		try {
			await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
			setLoginPassword("");
		} catch (err) {
			setLoginError(getAuthErrorMessage(err));
		} finally {
			setSubmittingLogin(false);
		}
	}

	async function handleLogout() {
		try {
			await signOut(auth);
		} catch {
			// Αγνόηση σφάλματος αποσύνδεσης
		}
	}

	if (authLoading) {
		return (
			<main style={{ maxWidth: "420px", margin: "80px auto", padding: "24px", fontFamily: "sans-serif", textAlign: "center", color: "#475569" }}>
				Έλεγχος σύνδεσης...
			</main>
		);
	}

	if (!user) {
		return (
			<main style={{ maxWidth: "420px", margin: "70px auto", padding: "0 16px", fontFamily: "sans-serif", color: "#1f2937" }}>
				<form
					onSubmit={handleLogin}
					style={{
						display: "grid",
						gap: "12px",
						padding: "24px",
						backgroundColor: "#fff",
						border: "1px solid #e2e8f0",
						borderRadius: "12px",
						boxShadow: "0 4px 16px rgba(15, 23, 42, 0.05)"
					}}
				>
					<div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
						<Lock size={22} color="#0284c7" />
						<div>
							<h1 style={{ margin: 0, fontSize: "20px", color: "#0f172a" }}>Σύνδεση Οδοντιατρείου</h1>
							<div style={{ fontSize: "12px", color: "#64748b" }}>Είσοδος εξουσιοδοτημένου χρήστη</div>
						</div>
					</div>

					<label style={labelStyle}>
						Email
						<input
							type="email"
							placeholder="name@clinic.gr"
							value={loginEmail}
							onChange={(e) => setLoginEmail(e.target.value)}
							required
							autoComplete="email"
							style={inputStyle}
						/>
					</label>

					<label style={labelStyle}>
						Κωδικός πρόσβασης
						<input
							type="password"
							placeholder="••••••••"
							value={loginPassword}
							onChange={(e) => setLoginPassword(e.target.value)}
							required
							autoComplete="current-password"
							style={inputStyle}
						/>
					</label>

					{loginError && (
						<div style={{ padding: "8px 10px", borderRadius: "6px", backgroundColor: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px" }}>
							{loginError}
						</div>
					)}

					<button type="submit" disabled={submittingLogin} style={primaryButtonStyle}>
						{submittingLogin ? "Γίνεται σύνδεση..." : "Σύνδεση"}
					</button>
				</form>
			</main>
		);
	}

	const isDoctorView = role === "doctor";
	const todayStr = getLocalTodayString();

	const allAppointments = patients.flatMap((patient) => {
		const visitsList = Array.isArray(patient.visits) ? patient.visits : [];
		return visitsList
			.filter((v) => v.status !== "Ακυρώθηκε" && v.date)
			.map((v) => ({
				...v,
				patientId: patient.id,
				patientName: patient.fullName || "ΧΩΡΙΣ ΟΝΟΜΑ",
				patientPhone: patient.mobilePhone || patient.homePhone || patient.phone || "",
				datePart: String(v.date).slice(0, 10)
			}));
	});

	const todayAppointments = allAppointments
		.filter((a) => a.datePart === todayStr)
		.sort((a, b) => (a.date || "").localeCompare(b.date || ""));

	const upcomingAppointments = allAppointments
		.filter((a) => a.datePart > todayStr)
		.sort((a, b) => (a.date || "").localeCompare(b.date || ""));

	const visibleAppointments =
		agendaTab === "today"
			? todayAppointments
			: agendaTab === "upcoming"
			? upcomingAppointments
			: [...todayAppointments, ...upcomingAppointments].sort((a, b) =>
					(a.date || "").localeCompare(b.date || "")
			  );

	const selectedVisitDatePart = String(visitDate || "").slice(0, 10) || todayStr;
	const selectedVisitMinutes = parseMinutesFromDateTime(visitDate);

	const selectedDayAppointments = allAppointments
		.filter((a) => a.datePart === selectedVisitDatePart)
		.sort((a, b) => (a.date || "").localeCompare(b.date || ""));

	const selectedDaySlots = buildDailyTimeSlots(selectedDayAppointments);
	const selectedDayFreeSlots = selectedDaySlots.filter((s) => !s.isBusy);

	const hasTimeOverlapWarning =
		selectedVisitMinutes !== null &&
		selectedDayAppointments.some((a) => {
			const bookedMin = parseMinutesFromDateTime(a.date);
			return bookedMin !== null && Math.abs(bookedMin - selectedVisitMinutes) < CLINIC_HOURS.stepMinutes;
		});

	const weekStartIso = weekAnchor === "selected" ? selectedVisitDatePart : todayStr;
	const nextSevenDays = Array.from({ length: 7 }, (_, idx) => {
		const iso = addDaysToIsoDate(weekStartIso, idx);
		const dayAppts = allAppointments
			.filter((a) => a.datePart === iso)
			.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
		const slots = buildDailyTimeSlots(dayAppts);
		const freeCount = slots.filter((s) => !s.isBusy).length;
		return {
			iso,
			weekday: getWeekdayLabelGreek(iso),
			bookedCount: dayAppts.length,
			freeCount
		};
	});

	function handlePickSlotTime(hhmm) {
		setVisitDate(`${selectedVisitDatePart}T${hhmm}`);
	}

	function handlePickDay(isoDate) {
		const currentTime = parseMinutesFromDateTime(visitDate);
		const timePart = currentTime !== null ? formatMinutesToHHMM(currentTime) : "09:00";
		setVisitDate(`${isoDate}T${timePart}`);
	}

	const debtors = patients
		.map((p) => ({ ...p, balance: getPatientBalance(p), oldestDebtDate: getOldestDebtDate(p) }))
		.filter((p) => p.balance > 0.004)
		.sort((a, b) =>
			debtSort === "oldest"
				? (a.oldestDebtDate || "9999").localeCompare(b.oldestDebtDate || "9999") || b.balance - a.balance
				: b.balance - a.balance
		);

	const totalClinicReceivables = debtors.reduce((sum, p) => sum + p.balance, 0);

	const selectedPatient = patients.find((p) => p.id === selectedId) || null;
	const patientVisits = Array.isArray(selectedPatient?.visits)
		? [...selectedPatient.visits].sort((a, b) => (b.date || "").localeCompare(a.date || ""))
		: [];

	const patientXrays = Array.isArray(selectedPatient?.xrayImages)
		? [...selectedPatient.xrayImages].sort((a, b) => (b.date || "").localeCompare(a.date || ""))
		: [];

	const totalCharged = patientVisits.reduce((sum, v) => sum + (Number(v.cost) || 0), 0);
	const totalPaid = patientVisits.reduce((sum, v) => sum + (Number(v.paid) || 0), 0);
	const balance = totalCharged - totalPaid;

	function handleCsvFileChange(e) {
		const file = e.target.files?.[0];
		setImportMessage("");
		if (!file) return;

		setCsvFileName(file.name);
		const reader = new FileReader();
		reader.onload = (event) => {
			const content = String(event.target?.result || "");
			const mapped = mapCsvToPatients(content);
			setStagedCsvPatients(mapped);
			setImportProgress({ done: 0, total: mapped.length });
		};
		reader.readAsText(file);
	}

	async function handleCommitCsvImport() {
		if (!stagedCsvPatients.length || importingCsv) return;

		const confirmed = window.confirm(
			`Εισαγωγή ${stagedCsvPatients.length} νέων καρτελών ασθενών στο Firestore σε παρτίδες των ${IMPORT_BATCH_SIZE};`
		);
		if (!confirmed) return;

		setImportingCsv(true);
		setImportMessage("");
		const total = stagedCsvPatients.length;
		let done = 0;

		try {
			for (let start = 0; start < total; start += IMPORT_BATCH_SIZE) {
				const chunk = stagedCsvPatients.slice(start, start + IMPORT_BATCH_SIZE);
				const batch = writeBatch(db);
				chunk.forEach((patientData) => {
					const newRef = doc(collection(db, "patients"));
					batch.set(newRef, patientData);
				});
				await batch.commit();
				done += chunk.length;
				setImportProgress({ done, total });
			}

			setImportMessage(`Ολοκληρώθηκε η εισαγωγή ${done} καρτελών ασθενών.`);
			setStagedCsvPatients([]);
			setCsvFileName("");
		} catch {
			setImportMessage(`Σφάλμα κατά την εισαγωγή (ολοκληρώθηκαν ${done}/${total}). Ελέγξτε τη σύνδεση/κανόνες.`);
		} finally {
			setImportingCsv(false);
		}
	}

	async function handleAddPatient(e) {
		e.preventDefault();
		const cleanName = toUpperClean(fullName).trim();
		if (!cleanName) return;

		const cleanMobile = mobilePhone.trim();
		const cleanHome = homePhone.trim();
		const cleanAddress = toUpperClean(address).trim();

		const docRef = await addDoc(collection(db, "patients"), {
			fullName: cleanName,
			mobilePhone: cleanMobile,
			homePhone: cleanHome,
			phone: cleanMobile || cleanHome,
			address: cleanAddress,
			birthDate: birthDate.trim(),
			allergies: allergies.trim(),
			medicalHistory: medicalHistory.trim(),
			notes: notes.trim(),
			doctorNotes: doctorNotes.trim(),
			visits: [],
			xrayImages: [],
			createdAt: Date.now()
		});

		setFullName("");
		setMobilePhone("");
		setHomePhone("");
		setAddress("");
		setBirthDate("");
		setAllergies("");
		setMedicalHistory("");
		setNotes("");
		setDoctorNotes("");

		setSelectedId(docRef.id);
		setIsEditing(false);
		setEditingVisitId(null);
		setEditingXrayId(null);
	}

	function handleSelectPatient(patient) {
		setSelectedId(patient.id);
		setIsEditing(false);
		setEditingVisitId(null);
		setEditingXrayId(null);
		setEditForm({
			fullName: toUpperClean(patient.fullName || ""),
			mobilePhone: patient.mobilePhone || (!patient.homePhone ? patient.phone || "" : ""),
			homePhone: patient.homePhone || "",
			address: toUpperClean(patient.address || ""),
			birthDate: patient.birthDate || "",
			allergies: patient.allergies || "",
			medicalHistory: patient.medicalHistory || "",
			notes: patient.notes || "",
			doctorNotes: patient.doctorNotes || ""
		});
	}

	function handleSelectPatientById(patientId) {
		const found = patients.find((p) => p.id === patientId);
		if (found) {
			handleSelectPatient(found);
		}
	}

	function handleStartEdit() {
		if (!selectedPatient) return;
		setEditForm({
			fullName: toUpperClean(selectedPatient.fullName || ""),
			mobilePhone: selectedPatient.mobilePhone || (!selectedPatient.homePhone ? selectedPatient.phone || "" : ""),
			homePhone: selectedPatient.homePhone || "",
			address: toUpperClean(selectedPatient.address || ""),
			birthDate: selectedPatient.birthDate || "",
			allergies: selectedPatient.allergies || "",
			medicalHistory: selectedPatient.medicalHistory || "",
			notes: selectedPatient.notes || "",
			doctorNotes: selectedPatient.doctorNotes || ""
		});
		setIsEditing(true);
	}

	async function handleSaveEdit(e) {
		e.preventDefault();
		const cleanName = toUpperClean(editForm.fullName).trim();
		if (!selectedPatient || !cleanName) return;

		const cleanMobile = editForm.mobilePhone.trim();
		const cleanHome = editForm.homePhone.trim();
		const cleanAddress = toUpperClean(editForm.address).trim();

		const patientRef = doc(db, "patients", selectedPatient.id);
		await updateDoc(patientRef, {
			fullName: cleanName,
			mobilePhone: cleanMobile,
			homePhone: cleanHome,
			phone: cleanMobile || cleanHome,
			address: cleanAddress,
			birthDate: editForm.birthDate.trim(),
			allergies: editForm.allergies.trim(),
			medicalHistory: editForm.medicalHistory.trim(),
			notes: editForm.notes.trim(),
			doctorNotes: editForm.doctorNotes.trim(),
			updatedAt: Date.now()
		});

		setIsEditing(false);
	}

	async function handleAddVisit(e) {
		e.preventDefault();
		if (!selectedPatient || !treatment.trim()) return;

		const parsedIso = ddMmYyyyToIsoDate(visitDateInput) || selectedVisitDatePart;
		const cleanTime = normalizeTimeToHHMM(visitTimeInput);
		const finalVisitDate = `${parsedIso}T${cleanTime}`;

		const numericCost = Math.max(0, Number(cost) || 0);
		const numericPaid = Math.max(0, Number(paid) || 0);

		const newVisit = {
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
			date: finalVisitDate,
			treatment: treatment.trim(),
			tooth: tooth.trim(),
			status,
			cost: numericCost,
			paid: numericPaid,
			notes: visitNotes.trim(),
			createdAt: Date.now()
		};

		const existingVisits = Array.isArray(selectedPatient.visits) ? selectedPatient.visits : [];
		const patientRef = doc(db, "patients", selectedPatient.id);

		await updateDoc(patientRef, {
			visits: [newVisit, ...existingVisits],
			updatedAt: Date.now()
		});

		setVisitDate(finalVisitDate);
		setTreatment("");
		setTooth("");
		setStatus("Προγραμματισμένο");
		setCost("");
		setPaid("");
		setVisitNotes("");
	}

	function handleStartVisitEdit(visit) {
		const rawDateStr = visit.date || getLocalNowInputValue();
		const [datePart, timePart] = String(rawDateStr).includes("T")
			? String(rawDateStr).split("T")
			: String(rawDateStr).split(" ");
		const isoPart = datePart || getLocalTodayString();
		const hhmmPart = normalizeTimeToHHMM(timePart ? timePart.slice(0, 5) : "09:00");

		setEditingVisitId(visit.id);
		setVisitEditForm({
			date: `${isoPart}T${hhmmPart}`,
			dateInput: isoDateToDdMmYyyy(isoPart),
			timeInput: hhmmPart,
			treatment: visit.treatment || "",
			tooth: visit.tooth || "",
			status: visit.status || "Προγραμματισμένο",
			cost: String(Number(visit.cost) || 0),
			paid: String(Number(visit.paid) || 0),
			notes: visit.notes || ""
		});
	}

	async function handleSaveVisitEdit(e, visitId) {
		e.preventDefault();
		if (!selectedPatient || !visitEditForm.treatment.trim()) return;

		const fallbackIso = String(visitEditForm.date || "").slice(0, 10) || getLocalTodayString();
		const parsedIso = ddMmYyyyToIsoDate(visitEditForm.dateInput) || fallbackIso;
		const cleanTime = normalizeTimeToHHMM(visitEditForm.timeInput);
		const finalDate = `${parsedIso}T${cleanTime}`;

		const existingVisits = Array.isArray(selectedPatient.visits) ? selectedPatient.visits : [];
		const updatedVisits = existingVisits.map((v) =>
			v.id === visitId
				? {
						...v,
						date: finalDate,
						treatment: visitEditForm.treatment.trim(),
						tooth: visitEditForm.tooth.trim(),
						status: visitEditForm.status,
						cost: Math.max(0, Number(visitEditForm.cost) || 0),
						paid: Math.max(0, Number(visitEditForm.paid) || 0),
						notes: visitEditForm.notes.trim()
				  }
				: v
		);

		await updateDoc(doc(db, "patients", selectedPatient.id), {
			visits: updatedVisits,
			updatedAt: Date.now()
		});

		setEditingVisitId(null);
	}

	async function handleCompleteAndPayVisit(visitId) {
		if (!selectedPatient) return;
		const existingVisits = Array.isArray(selectedPatient.visits) ? selectedPatient.visits : [];

		const updatedVisits = existingVisits.map((v) => {
			if (v.id !== visitId) return v;
			const dueCents = Math.max(0, toCents(v.cost) - toCents(v.paid));
			const payments = Array.isArray(v.payments) ? v.payments : [];
			return {
				...v,
				status: "Ολοκληρώθηκε",
				paid: Number(v.cost) || 0,
				payments:
					dueCents > 0
						? [...payments, { id: makeId(), batchId: makeId(), amount: dueCents / 100, method: "", date: getLocalNowInputValue(), note: "" }]
						: payments
			};
		});

		await updateDoc(doc(db, "patients", selectedPatient.id), {
			visits: updatedVisits,
			updatedAt: Date.now()
		});
	}

	async function handleDeleteVisit(visitId) {
		if (!selectedPatient) return;
		const confirmed = window.confirm("Διαγραφή αυτής της εγγραφής ραντεβού / θεραπείας;");
		if (!confirmed) return;

		const existingVisits = Array.isArray(selectedPatient.visits) ? selectedPatient.visits : [];
		const updatedVisits = existingVisits.filter((v) => v.id !== visitId);

		await updateDoc(doc(db, "patients", selectedPatient.id), {
			visits: updatedVisits,
			updatedAt: Date.now()
		});

		if (editingVisitId === visitId) {
			setEditingVisitId(null);
		}
	}

	async function handleAddXray(e) {
		e.preventDefault();
		if (!selectedPatient || !xrayUrl.trim()) return;

		const cleanUrl = normalizeHttpUrl(xrayUrl);
		if (!cleanUrl) return;

		const newXray = {
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
			type: xrayType,
			tooth: xrayTooth.trim(),
			date: xrayDate || getLocalTodayString(),
			url: cleanUrl,
			notes: xrayNotes.trim(),
			createdAt: Date.now()
		};

		const existingXrays = Array.isArray(selectedPatient.xrayImages)
			? selectedPatient.xrayImages
			: [];

		await updateDoc(doc(db, "patients", selectedPatient.id), {
			xrayImages: [newXray, ...existingXrays],
			updatedAt: Date.now()
		});

		setXrayTooth("");
		setXrayUrl("");
		setXrayNotes("");
	}

	function handleStartXrayEdit(xray) {
		setEditingXrayId(xray.id);
		setXrayEditForm({
			type: xray.type || "Πανοραμική",
			tooth: xray.tooth || "",
			date: xray.date || getLocalTodayString(),
			url: xray.url || "",
			notes: xray.notes || ""
		});
	}

	async function handleSaveXrayEdit(e, xrayId) {
		e.preventDefault();
		if (!selectedPatient || !xrayEditForm.url.trim()) return;

		const cleanUrl = normalizeHttpUrl(xrayEditForm.url);
		if (!cleanUrl) return;

		const existingXrays = Array.isArray(selectedPatient.xrayImages)
			? selectedPatient.xrayImages
			: [];

		const updatedXrays = existingXrays.map((x) =>
			x.id === xrayId
				? {
						...x,
						type: xrayEditForm.type || "Πανοραμική",
						tooth: xrayEditForm.tooth.trim(),
						date: xrayEditForm.date || getLocalTodayString(),
						url: cleanUrl,
						notes: xrayEditForm.notes.trim(),
						updatedAt: Date.now()
				  }
				: x
		);

		await updateDoc(doc(db, "patients", selectedPatient.id), {
			xrayImages: updatedXrays,
			updatedAt: Date.now()
		});

		setEditingXrayId(null);
	}

	async function handleDeleteXray(xrayId) {
		if (!selectedPatient) return;
		const confirmed = window.confirm("Διαγραφή αυτής της καταχώρησης ακτινογραφίας;");
		if (!confirmed) return;

		const existingXrays = Array.isArray(selectedPatient.xrayImages)
			? selectedPatient.xrayImages
			: [];
		const updatedXrays = existingXrays.filter((x) => x.id !== xrayId);

		await updateDoc(doc(db, "patients", selectedPatient.id), {
			xrayImages: updatedXrays,
			updatedAt: Date.now()
		});

		if (editingXrayId === xrayId) {
			setEditingXrayId(null);
		}
	}

	async function handleDeletePatient(id) {
		const confirmed = window.confirm("Είστε βέβαιοι ότι θέλετε να διαγράψετε αυτή την καρτέλα ασθενή;");
		if (!confirmed) return;

		await deleteDoc(doc(db, "patients", id));
		if (selectedId === id) {
			setSelectedId(null);
			setIsEditing(false);
			setEditingVisitId(null);
			setEditingXrayId(null);
		}
	}

	// ---------------------------------------------------------------------
	// Ημερολόγιο, γρήγορο ραντεβού & είσπραξη
	// ---------------------------------------------------------------------

	function showToast(message, type = "ok") {
		setToast({ message, type, id: Date.now() });
	}

	function closeApptModal() {
		setApptModalOpen(false);
		setModalError("");
	}

	function closeApptDetail() {
		setApptDetail(null);
		setModalError("");
	}

	function closePaymentModal() {
		setPaymentModal(null);
		setModalError("");
	}

	function openNewAppt(prefill = {}) {
		setModalError("");
		setQa(
			makeQuickForm({
				date: prefill.date || (agendaView === "day" ? calendarDate : todayStr),
				time: prefill.time || "",
				patientId: prefill.patientId || null
			})
		);
		setApptModalOpen(true);
	}

	async function handleSaveQuickAppt(e) {
		e.preventDefault();
		if (modalBusy || !qaCanSave) return;

		setModalBusy(true);
		setModalError("");
		try {
			const time = formatMinutesToHHMM(qaMinutes);
			const newVisit = {
				id: makeId(),
				date: `${qa.date}T${time}`,
				duration: Number(qa.duration) || CLINIC_HOURS.stepMinutes,
				treatment: qa.reason.trim() || "Ραντεβού",
				tooth: "",
				status: "Προγραμματισμένο",
				cost: 0,
				paid: 0,
				notes: qa.notes.trim(),
				createdAt: Date.now()
			};

			let patientName = "";
			if (qaSelectedPatient) {
				patientName = qaSelectedPatient.fullName || "";
				const existingVisits = Array.isArray(qaSelectedPatient.visits) ? qaSelectedPatient.visits : [];
				await updateDoc(doc(db, "patients", qaSelectedPatient.id), {
					visits: [newVisit, ...existingVisits],
					updatedAt: Date.now()
				});
			} else {
				const cleanName = toUpperClean(qa.newName).trim();
				const cleanPhone = qa.newPhone.trim();
				patientName = cleanName;
				await addDoc(collection(db, "patients"), {
					fullName: cleanName,
					mobilePhone: cleanPhone,
					homePhone: "",
					phone: cleanPhone,
					address: "",
					birthDate: "",
					allergies: "",
					medicalHistory: "",
					notes: "",
					doctorNotes: "",
					visits: [newVisit],
					xrayImages: [],
					createdAt: Date.now()
				});
			}

			setCalendarDate(qa.date);
			setApptModalOpen(false);
			showToast(`Κλείστηκε ραντεβού: ${toUpperClean(patientName)} · ${formatDateGreek(qa.date)} ${time}`);
		} catch {
			setModalError("Η αποθήκευση απέτυχε. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.");
		} finally {
			setModalBusy(false);
		}
	}

	function openApptDetail(appt) {
		setModalError("");
		setApptDetail({ patientId: appt.patientId, visitId: appt.id });
		const mins = parseMinutesFromDateTime(appt.date);
		setDetailForm({
			date: appt.datePart,
			time: mins !== null ? formatMinutesToHHMM(mins) : "",
			duration: getApptDuration(appt)
		});
	}

	async function patchVisit(patientId, visitId, patch) {
		const patient = patients.find((p) => p.id === patientId);
		if (!patient) throw new Error("Ο ασθενής δεν βρέθηκε");
		const existingVisits = Array.isArray(patient.visits) ? patient.visits : [];
		const updatedVisits = existingVisits.map((v) => (v.id === visitId ? { ...v, ...patch } : v));
		await updateDoc(doc(db, "patients", patientId), {
			visits: updatedVisits,
			updatedAt: Date.now()
		});
	}

	async function handleSaveApptDetail() {
		if (!apptDetail || modalBusy) return;
		if (!detailForm.date || detailMinutes === null) {
			setModalError("Συμπληρώστε έγκυρη ημερομηνία και ώρα.");
			return;
		}
		setModalBusy(true);
		setModalError("");
		try {
			const time = formatMinutesToHHMM(detailMinutes);
			await patchVisit(apptDetail.patientId, apptDetail.visitId, {
				date: `${detailForm.date}T${time}`,
				duration: Number(detailForm.duration) || CLINIC_HOURS.stepMinutes
			});
			setCalendarDate(detailForm.date);
			setApptDetail(null);
			showToast(`Το ραντεβού μεταφέρθηκε: ${formatDateGreek(detailForm.date)} ${time}`);
		} catch {
			setModalError("Η αποθήκευση απέτυχε. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.");
		} finally {
			setModalBusy(false);
		}
	}

	async function handleApptStatus(status) {
		if (!apptDetail || modalBusy) return;
		if (status === "Ακυρώθηκε") {
			const confirmed = window.confirm("Ακύρωση αυτού του ραντεβού; Η ώρα θα ελευθερωθεί στο πρόγραμμα.");
			if (!confirmed) return;
		}
		setModalBusy(true);
		setModalError("");
		try {
			await patchVisit(apptDetail.patientId, apptDetail.visitId, { status });
			setApptDetail(null);
			showToast(status === "Ακυρώθηκε" ? "Το ραντεβού ακυρώθηκε." : `Κατάσταση: ${status}`);
		} catch {
			setModalError("Η αλλαγή απέτυχε. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.");
		} finally {
			setModalBusy(false);
		}
	}

	function openPayment(patientId) {
		const patient = patients.find((p) => p.id === patientId);
		if (!patient) return;
		const cents = Math.max(0, toCents(getPatientBalance(patient)));
		setModalError("");
		setPayForm({ amount: (cents / 100).toFixed(2), method: PAYMENT_METHODS[0], note: "" });
		setPaymentModal({ patientId, done: null });
	}

	async function handleSubmitPayment(e) {
		e.preventDefault();
		if (!payPatient || !payAmountValid || modalBusy) return;

		setModalBusy(true);
		setModalError("");
		try {
			const allocations = allocatePayment(payPatient, payAmountCents);
			const batchId = makeId();
			const when = getLocalNowInputValue();
			const note = payForm.note.trim();
			const takeById = {};
			allocations.forEach((a) => {
				takeById[a.visit.id] = a.takeCents;
			});

			const existingVisits = Array.isArray(payPatient.visits) ? payPatient.visits : [];
			const updatedVisits = existingVisits.map((v) => {
				const take = takeById[v.id];
				if (!take) return v;
				return {
					...v,
					paid: (toCents(v.paid) + take) / 100,
					payments: [
						...(Array.isArray(v.payments) ? v.payments : []),
						{ id: makeId(), batchId, amount: take / 100, method: payForm.method, date: when, note }
					]
				};
			});

			await updateDoc(doc(db, "patients", payPatient.id), {
				visits: updatedVisits,
				updatedAt: Date.now()
			});

			setPaymentModal({
				patientId: payPatient.id,
				done: {
					entry: {
						key: batchId,
						date: when,
						method: payForm.method,
						note,
						amount: payAmountCents / 100,
						items: Array.from(new Set(allocations.map((a) => a.visit.treatment || "Ραντεβού")))
					},
					remainingCents: payBalanceCents - payAmountCents
				}
			});
		} catch {
			setModalError("Η καταχώρηση απέτυχε. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.");
		} finally {
			setModalBusy(false);
		}
	}

	function renderModal({ title, onClose, children, maxWidth = 520 }) {
		return (
			<div
				role="dialog"
				aria-modal="true"
				aria-label={title}
				onMouseDown={(e) => {
					if (e.target === e.currentTarget) onClose();
				}}
				style={{
					position: "fixed",
					inset: 0,
					zIndex: 1000,
					backgroundColor: "rgba(15, 23, 42, 0.45)",
					overflowY: "auto",
					padding: "24px 12px",
					display: "flex",
					alignItems: "flex-start",
					justifyContent: "center"
				}}
			>
				<div
					style={{
						width: "100%",
						maxWidth: `${maxWidth}px`,
						marginTop: "3vh",
						padding: "18px",
						backgroundColor: "#fff",
						borderRadius: "12px",
						boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
						fontFamily: "sans-serif",
						color: "#1f2937"
					}}
				>
					<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
						<h2 style={{ margin: 0, fontSize: "17px", color: "#0f172a" }}>{title}</h2>
						<button
							type="button"
							onClick={onClose}
							aria-label="Κλείσιμο"
							style={{ padding: "6px", background: "transparent", border: "1px solid #e2e8f0", borderRadius: "6px", color: "#64748b", cursor: "pointer", display: "inline-flex" }}
						>
							<X size={16} />
						</button>
					</div>
					{children}
				</div>
			</div>
		);
	}

	// --- Παράγωγες τιμές: ημερολόγιο ---
	const calDate = calendarDate || todayStr;
	const calAppointments = allAppointments.filter((a) => a.datePart === calDate);
	const calBlocks = layoutDayBlocks(calAppointments);
	const calFreeSlotCount = buildDailyTimeSlots(calAppointments).filter((s) => !s.isBusy).length;
	const calRangeStart = Math.min(
		DAY_START_MIN,
		...calBlocks.map((b) => Math.floor(b.start / CLINIC_HOURS.stepMinutes) * CLINIC_HOURS.stepMinutes)
	);
	const calRangeEnd = Math.max(
		DAY_END_MIN + CLINIC_HOURS.stepMinutes,
		...calBlocks.map((b) => Math.ceil(b.end / CLINIC_HOURS.stepMinutes) * CLINIC_HOURS.stepMinutes)
	);
	const calHeightPx = (calRangeEnd - calRangeStart) * CAL_PX_PER_MIN;
	const calRowMarks = [];
	for (let m = calRangeStart; m < calRangeEnd; m += CLINIC_HOURS.stepMinutes) {
		calRowMarks.push(m);
	}
	const calWeekMonday = (() => {
		const parts = calDate.split("-").map(Number);
		const dt = new Date(parts[0], parts[1] - 1, parts[2]);
		return addDaysToIsoDate(calDate, -((dt.getDay() + 6) % 7));
	})();
	const calWeekDays = Array.from({ length: 7 }, (_, i) => {
		const iso = addDaysToIsoDate(calWeekMonday, i);
		return {
			iso,
			weekday: getWeekdayLabelGreek(iso),
			dayNum: iso.slice(8, 10),
			count: allAppointments.filter((a) => a.datePart === iso).length
		};
	});

	// --- Παράγωγες τιμές: γρήγορο ραντεβού ---
	const qaMinutes = hhmmToMinutes(qa.time);
	const qaDayAppts = allAppointments.filter((a) => a.datePart === qa.date);
	const qaSlots = buildQuickSlots(qaDayAppts, Number(qa.duration) || CLINIC_HOURS.stepMinutes);
	const qaConflicts = findApptConflicts(qaDayAppts, qaMinutes, Number(qa.duration) || CLINIC_HOURS.stepMinutes);
	const qaSelectedPatient = qa.patientId ? patients.find((p) => p.id === qa.patientId) || null : null;
	const qaQueryFolded = foldText(qa.patientQuery).trim();
	const qaQueryDigits = qa.patientQuery.replace(/\D/g, "");
	const qaMatches =
		!qaSelectedPatient && qaQueryFolded.length >= 2
			? patients
					.filter((p) => {
						const nameMatch = foldText(p.fullName).includes(qaQueryFolded);
						const phoneMatch =
							qaQueryDigits.length >= 3 &&
							[p.mobilePhone, p.homePhone, p.phone].some((ph) => String(ph || "").replace(/\D/g, "").includes(qaQueryDigits));
						return nameMatch || phoneMatch;
					})
					.slice(0, 6)
			: [];
	const qaCanSave =
		Boolean(qa.date) &&
		qaMinutes !== null &&
		Boolean(qaSelectedPatient || (qa.newPatientMode && qa.newName.trim()));

	// --- Παράγωγες τιμές: λεπτομέρειες ραντεβού ---
	const detailPatient = apptDetail ? patients.find((p) => p.id === apptDetail.patientId) || null : null;
	const detailVisit =
		detailPatient && Array.isArray(detailPatient.visits)
			? detailPatient.visits.find((v) => v.id === apptDetail.visitId) || null
			: null;
	const detailMinutes = hhmmToMinutes(detailForm.time);
	const detailConflicts = detailVisit
		? findApptConflicts(
				allAppointments.filter((a) => a.datePart === detailForm.date),
				detailMinutes,
				Number(detailForm.duration) || CLINIC_HOURS.stepMinutes,
				detailVisit.id
		  )
		: [];
	const detailBalance = detailPatient ? getPatientBalance(detailPatient) : 0;

	// --- Παράγωγες τιμές: είσπραξη ---
	const payPatient = paymentModal ? patients.find((p) => p.id === paymentModal.patientId) || null : null;
	const payBalanceCents = payPatient ? Math.max(0, toCents(getPatientBalance(payPatient))) : 0;
	const payAmountNum = parseAmountInput(payForm.amount);
	const payAmountCents = Number.isFinite(payAmountNum) ? toCents(payAmountNum) : 0;
	const payAmountValid = payAmountCents > 0 && payAmountCents <= payBalanceCents;
	const payPreview = payPatient && payAmountValid ? allocatePayment(payPatient, payAmountCents) : [];
	const paymentHistory = selectedPatient ? getPaymentHistory(selectedPatient) : { list: [], legacy: 0 };

	const trimmedSearch = search.trim().toLowerCase();
	const hasSearchOrFilter = Boolean(trimmedSearch) || (!isDoctorView && onlyWithBalance);

	const matchingPatients = hasSearchOrFilter
		? patients.filter((p) => {
				const matchesQuery =
					!trimmedSearch ||
					(p.fullName || "").toLowerCase().includes(trimmedSearch) ||
					(p.mobilePhone || "").includes(search.trim()) ||
					(p.homePhone || "").includes(search.trim()) ||
					(p.phone || "").includes(search.trim()) ||
					(p.address || "").toLowerCase().includes(trimmedSearch) ||
					(p.allergies || "").toLowerCase().includes(trimmedSearch);
				const matchesBalance = !(!isDoctorView && onlyWithBalance) || getPatientBalance(p) > 0;
				return matchesQuery && matchesBalance;
		  })
		: [];

	const filteredPatients = matchingPatients.slice(0, 25);

	return (
		<main style={{ maxWidth: "1180px", margin: "28px auto", padding: "0 16px", fontFamily: "sans-serif", color: "#1f2937" }}>
			{/* Επικεφαλίδα, Διακόπτης Γραμματεία / Ιατρός & Αποσύνδεση */}
			<header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "20px", borderBottom: "1px solid #e5e7eb", paddingBottom: "16px" }}>
				<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
					<Stethoscope size={28} color="#0284c7" />
					<div>
						<h1 style={{ margin: 0, fontSize: "24px" }}>
							Οδοντιατρείο — {isDoctorView ? "Προφίλ Ιατρού" : "Γραμματεία"}
						</h1>
						<div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
							{user.email} · {isDoctorView
								? "Κλινική καρτέλα, ιστορικό, παρατηρήσεις ιατρού, πράξεις & ακτινογραφίες"
								: "Ραντεβού, υπόλοιπα πελατών, χρεώσεις & πληρωμές"}
						</div>
					</div>
				</div>

				<div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
					<div
						role="group"
						aria-label="Επιλογή προφίλ χρήστη"
						style={{
							display: "inline-flex",
							padding: "4px",
							borderRadius: "10px",
							backgroundColor: "#f1f5f9",
							border: "1px solid #cbd5e1",
							gap: "4px"
						}}
					>
						<button
							type="button"
							onClick={() => setRole("reception")}
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "6px",
								padding: "7px 13px",
								borderRadius: "7px",
								border: "none",
								cursor: "pointer",
								fontSize: "13px",
								fontWeight: "700",
								backgroundColor: !isDoctorView ? "#0284c7" : "transparent",
								color: !isDoctorView ? "#fff" : "#334155"
							}}
						>
							<ClipboardList size={15} />
							Γραμματεία
						</button>
						<button
							type="button"
							onClick={() => setRole("doctor")}
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "6px",
								padding: "7px 13px",
								borderRadius: "7px",
								border: "none",
								cursor: "pointer",
								fontSize: "13px",
								fontWeight: "700",
								backgroundColor: isDoctorView ? "#0f766e" : "transparent",
								color: isDoctorView ? "#fff" : "#334155"
							}}
						>
							<UserCheck size={15} />
							Ιατρός
						</button>
					</div>

					<div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 14px", borderRadius: "10px", backgroundColor: totalClinicReceivables > 0 ? "#fffbeb" : "#f8fafc", border: totalClinicReceivables > 0 ? "1px solid #fde68a" : "1px solid #e2e8f0" }}>
						<Wallet size={18} color={totalClinicReceivables > 0 ? "#b45309" : "#64748b"} />
						<div style={{ fontSize: "13px" }}>
							<span style={{ color: "#64748b" }}>Σύνολο οφειλών: </span>
							<strong style={{ fontSize: "15px", color: totalClinicReceivables > 0 ? "#b45309" : "#0f172a" }}>
								{totalClinicReceivables.toFixed(2)} €
							</strong>
							<span style={{ color: "#64748b", marginLeft: "6px" }}>({debtors.length})</span>
						</div>
					</div>

					<button type="button" onClick={handleLogout} style={secondaryButtonStyle} title="Αποσύνδεση">
						<LogOut size={14} />
						Αποσύνδεση
					</button>
				</div>
			</header>

			{!isDoctorView && (
				<section style={{ marginBottom: "24px", padding: "16px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
					<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
						<h2 style={{ margin: 0, fontSize: "16px", color: "#0f172a", display: "flex", alignItems: "center", gap: "7px" }}>
							<CalendarClock size={18} color="#0284c7" />
							Πρόγραμμα Ραντεβού Ιατρείου ({formatDateGreek(todayStr)})
						</h2>

						<div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
							<div
								role="group"
								aria-label="Προβολή προγράμματος"
								style={{ display: "inline-flex", padding: "3px", borderRadius: "8px", backgroundColor: "#e2e8f0", gap: "3px" }}
							>
								{[
									["day", "Ημέρα"],
									["list", "Λίστα"]
								].map(([key, label]) => (
									<button
										key={key}
										type="button"
										onClick={() => setAgendaView(key)}
										aria-pressed={agendaView === key}
										style={{
											padding: "5px 12px",
											borderRadius: "6px",
											border: "none",
											fontSize: "12px",
											fontWeight: "700",
											cursor: "pointer",
											backgroundColor: agendaView === key ? "#fff" : "transparent",
											color: agendaView === key ? "#0f172a" : "#475569",
											boxShadow: agendaView === key ? "0 1px 2px rgba(15, 23, 42, 0.15)" : "none"
										}}
									>
										{label}
									</button>
								))}
							</div>
							{agendaView === "list" && (
								<div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
							<button
								type="button"
								onClick={() => setAgendaTab("today")}
								style={{
									...secondaryButtonStyle,
									backgroundColor: agendaTab === "today" ? "#0284c7" : "#fff",
									color: agendaTab === "today" ? "#fff" : "#0f172a",
									borderColor: agendaTab === "today" ? "#0284c7" : "#cbd5e1"
								}}
							>
								Σημερινά ({todayAppointments.length})
							</button>
							<button
								type="button"
								onClick={() => setAgendaTab("upcoming")}
								style={{
									...secondaryButtonStyle,
									backgroundColor: agendaTab === "upcoming" ? "#0284c7" : "#fff",
									color: agendaTab === "upcoming" ? "#fff" : "#0f172a",
									borderColor: agendaTab === "upcoming" ? "#0284c7" : "#cbd5e1"
								}}
							>
								Επερχόμενα ({upcomingAppointments.length})
							</button>
							<button
								type="button"
								onClick={() => setAgendaTab("all")}
								style={{
									...secondaryButtonStyle,
									backgroundColor: agendaTab === "all" ? "#0284c7" : "#fff",
									color: agendaTab === "all" ? "#fff" : "#0f172a",
									borderColor: agendaTab === "all" ? "#0284c7" : "#cbd5e1"
								}}
							>
								Όλα ({todayAppointments.length + upcomingAppointments.length})
							</button>
						</div>
							)}
							<button type="button" onClick={() => openNewAppt()} style={primaryButtonStyle}>
								<PlusCircle size={16} />
								Νέο ραντεβού
							</button>
						</div>
					</div>

					{agendaView === "day" && (
						<div>
							<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
								<div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
									<button type="button" onClick={() => setCalendarDate(addDaysToIsoDate(calDate, -1))} style={secondaryButtonStyle} aria-label="Προηγούμενη ημέρα" title="Προηγούμενη ημέρα">
										<ChevronLeft size={16} />
									</button>
									<button
										type="button"
										onClick={() => setCalendarDate(todayStr)}
										style={{ ...secondaryButtonStyle, ...(calDate === todayStr ? { backgroundColor: "#e0f2fe", borderColor: "#7dd3fc", color: "#075985" } : {}) }}
									>
										Σήμερα
									</button>
									<button type="button" onClick={() => setCalendarDate(addDaysToIsoDate(calDate, 1))} style={secondaryButtonStyle} aria-label="Επόμενη ημέρα" title="Επόμενη ημέρα">
										<ChevronRight size={16} />
									</button>
									<input
										type="date"
										value={calDate}
										onChange={(e) => {
											if (e.target.value) setCalendarDate(e.target.value);
										}}
										aria-label="Επιλογή ημέρας"
										style={{ ...inputStyle, width: "auto", padding: "6px 8px", fontSize: "13px" }}
									/>
								</div>
								<div style={{ fontSize: "13px", color: "#334155" }}>
									<strong>
										{getWeekdayLabelGreek(calDate)} {formatDateGreek(calDate)}
									</strong>
									{" · "}
									{calAppointments.length} ραντεβού{" · "}
									{calFreeSlotCount} ελεύθερα ημίωρα
								</div>
							</div>

							<div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "6px", marginBottom: "10px" }}>
								{calWeekDays.map((day) => {
									const active = day.iso === calDate;
									const isToday = day.iso === todayStr;
									return (
										<button
											key={day.iso}
											type="button"
											onClick={() => setCalendarDate(day.iso)}
											style={{
												display: "grid",
												gap: "1px",
												justifyItems: "center",
												padding: "6px 2px",
												borderRadius: "8px",
												cursor: "pointer",
												border: active ? "1.5px solid #0284c7" : isToday ? "1px solid #7dd3fc" : "1px solid #e2e8f0",
												backgroundColor: active ? "#0284c7" : "#fff",
												color: active ? "#fff" : "#0f172a"
											}}
										>
											<span style={{ fontSize: "11px", fontWeight: "600", opacity: 0.85 }}>{day.weekday}</span>
											<span style={{ fontSize: "14px", fontWeight: "700" }}>{day.dayNum}</span>
											<span style={{ fontSize: "11px", color: active ? "#e0f2fe" : day.count > 0 ? "#0369a1" : "#94a3b8" }}>
												{day.count > 0 ? `${day.count} ραντ.` : "—"}
											</span>
										</button>
									);
								})}
							</div>

							<div style={{ fontSize: "12px", color: "#64748b", marginBottom: "6px" }}>
								{calAppointments.length === 0
									? "Δεν υπάρχουν ραντεβού αυτή την ημέρα. Πατήστε σε μια ώρα για να κλείσετε."
									: "Πατήστε σε κενή ώρα για νέο ραντεβού, ή σε ραντεβού για λεπτομέρειες και αλλαγή ώρας."}
							</div>

							<div ref={calScrollRef} style={{ maxHeight: "560px", overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: "8px", backgroundColor: "#fff" }}>
								<div style={{ position: "relative", height: `${calHeightPx}px` }}>
									{calRowMarks.map((m) => {
										const top = (m - calRangeStart) * CAL_PX_PER_MIN;
										const isHour = m % 60 === 0;
										const label = formatMinutesToHHMM(m);
										return (
											<div key={`row-${m}`}>
												<div
													style={{
														position: "absolute",
														top: `${top + 2}px`,
														left: 0,
														width: `${CAL_GUTTER_PX}px`,
														paddingRight: "8px",
														boxSizing: "border-box",
														textAlign: "right",
														fontSize: "11px",
														fontWeight: isHour ? "700" : "500",
														color: isHour ? "#334155" : "#94a3b8"
													}}
												>
													{label}
												</div>
												<button
													type="button"
													onClick={() => openNewAppt({ date: calDate, time: label })}
													title={`Νέο ραντεβού στις ${label}`}
													aria-label={`Νέο ραντεβού στις ${label}`}
													onMouseEnter={(e) => {
														e.currentTarget.style.backgroundColor = "#f0f9ff";
													}}
													onMouseLeave={(e) => {
														e.currentTarget.style.backgroundColor = "transparent";
													}}
													style={{
														position: "absolute",
														top: `${top}px`,
														left: `${CAL_GUTTER_PX}px`,
														right: 0,
														height: `${CLINIC_HOURS.stepMinutes * CAL_PX_PER_MIN}px`,
														padding: 0,
														background: "transparent",
														border: "none",
														borderTop: isHour ? "1px solid #e2e8f0" : "1px dashed #f1f5f9",
														cursor: "pointer"
													}}
												/>
											</div>
										);
									})}

									{calBlocks.map(({ appt, start, end, col, cols }) => {
										const top = (start - calRangeStart) * CAL_PX_PER_MIN;
										const height = Math.max(22, (end - start) * CAL_PX_PER_MIN - 2);
										const done = appt.status === "Ολοκληρώθηκε";
										const colors = done
											? { bg: "#dcfce7", border: "#86efac", accent: "#16a34a", text: "#166534" }
											: { bg: "#e0f2fe", border: "#7dd3fc", accent: "#0284c7", text: "#075985" };
										const compact = height < 44;
										return (
											<button
												key={`${appt.patientId}-${appt.id}`}
												type="button"
												onClick={() => openApptDetail(appt)}
												title={`${formatMinutesToHHMM(start)}–${formatMinutesToHHMM(end)} · ${toUpperClean(appt.patientName)} · ${appt.treatment}`}
												style={{
													position: "absolute",
													top: `${top}px`,
													height: `${height}px`,
													left: `calc(${CAL_GUTTER_PX}px + (100% - ${CAL_GUTTER_PX}px) * ${col} / ${cols} + 2px)`,
													width: `calc((100% - ${CAL_GUTTER_PX}px) / ${cols} - 6px)`,
													boxSizing: "border-box",
													overflow: "hidden",
													textAlign: "left",
													padding: "3px 7px",
													borderRadius: "6px",
													border: `1px solid ${colors.border}`,
													borderLeft: `4px solid ${colors.accent}`,
													backgroundColor: colors.bg,
													color: colors.text,
													fontSize: "12px",
													lineHeight: 1.3,
													cursor: "pointer",
													zIndex: 2
												}}
											>
												<div style={{ fontWeight: "700", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
													{compact ? `${formatMinutesToHHMM(start)} ` : ""}
													{toUpperClean(appt.patientName)}
												</div>
												{!compact && (
													<div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
														{formatMinutesToHHMM(start)}–{formatMinutesToHHMM(end)} · {appt.treatment}
													</div>
												)}
												{height >= 66 && appt.patientPhone && (
													<div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", opacity: 0.85 }}>{appt.patientPhone}</div>
												)}
											</button>
										);
									})}

									{calDate === todayStr && nowMinutes >= calRangeStart && nowMinutes <= calRangeEnd && (
										<div
											aria-hidden="true"
											style={{
												position: "absolute",
												left: `${CAL_GUTTER_PX - 4}px`,
												right: 0,
												top: `${(nowMinutes - calRangeStart) * CAL_PX_PER_MIN}px`,
												height: 0,
												borderTop: "2px solid #ef4444",
												zIndex: 3,
												pointerEvents: "none"
											}}
										>
											<span style={{ position: "absolute", left: "-4px", top: "-5px", width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#ef4444" }} />
										</div>
									)}
								</div>
							</div>
						</div>
					)}

					{agendaView === "list" && (
						<>
					{visibleAppointments.length === 0 ? (
						<p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
							{agendaTab === "today"
								? "Δεν υπάρχουν καταχωρημένα ραντεβού για σήμερα."
								: agendaTab === "upcoming"
								? "Δεν υπάρχουν επερχόμενα ραντεβού."
								: "Δεν υπάρχουν καταχωρημένα ραντεβού."}
						</p>
					) : (
						<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: "10px" }}>
							{visibleAppointments.map((appt) => {
								const formattedDateTime = formatDateTimeGreek(appt.date);
								const isToday = appt.datePart === todayStr;

								return (
									<div
										key={`${appt.patientId}-${appt.id}`}
										style={{
											display: "flex",
											justifyContent: "space-between",
											alignItems: "center",
											gap: "8px",
											padding: "10px 12px",
											backgroundColor: "#fff",
											border: isToday ? "1px solid #7dd3fc" : "1px solid #e2e8f0",
											borderRadius: "8px"
										}}
									>
										<div style={{ display: "grid", gap: "2px" }}>
											<div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
												<strong style={{ fontSize: "14px", color: "#0f172a" }}>{appt.patientName}</strong>
												<span
													style={{
														fontSize: "11px",
														fontWeight: "700",
														padding: "1px 6px",
														borderRadius: "999px",
														backgroundColor: isToday ? "#e0f2fe" : "#f1f5f9",
														color: isToday ? "#0369a1" : "#475569"
													}}
												>
													{isToday ? "Σήμερα" : formatDateGreek(appt.datePart)}
												</span>
											</div>
											<div style={{ fontSize: "12px", color: "#334155" }}>
												{appt.treatment}
												{appt.tooth ? ` · Δόντι ${appt.tooth}` : ""}
											</div>
											<div style={{ fontSize: "12px", color: "#64748b" }}>
												{formattedDateTime}
												{appt.patientPhone ? ` · ${appt.patientPhone}` : ""}
											</div>
										</div>

										<button
											type="button"
											onClick={() => handleSelectPatientById(appt.patientId)}
											style={secondaryButtonStyle}
										>
											Καρτέλα
										</button>
									</div>
								);
							})}
						</div>
					)}
						</>
					)}
				</section>
			)}

			<div style={{ display: "grid", gridTemplateColumns: "minmax(300px, 370px) 1fr", gap: "24px", alignItems: "start" }}>
				{/* Αριστερή Στήλη */}
				<section style={{ display: "grid", gap: "18px" }}>
					<div>
						<div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px", padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: "8px", backgroundColor: "#fff" }}>
							<Search size={18} color="#64748b" />
							<input
								type="text"
								placeholder="Αναζήτηση: όνομα, τηλέφωνο, περιοχή..."
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								style={{ flex: 1, padding: "10px 4px", border: "none", outline: "none", fontSize: "14px" }}
							/>
							{search && (
								<button
									type="button"
									onClick={() => setSearch("")}
									title="Καθαρισμός αναζήτησης"
									style={{ padding: "4px", background: "transparent", border: "none", color: "#64748b", cursor: "pointer", display: "inline-flex" }}
								>
									<X size={15} />
								</button>
							)}
						</div>

						{!isDoctorView && (
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px", flexWrap: "wrap" }}>
								<label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#334155", cursor: "pointer" }}>
									<input
										type="checkbox"
										checked={onlyWithBalance}
										onChange={(e) => setOnlyWithBalance(e.target.checked)}
									/>
									Μόνο με υπόλοιπο
								</label>

								{hasSearchOrFilter && !loading && (
									<span style={{ fontSize: "11px", color: "#64748b", fontWeight: "600" }}>
										{matchingPatients.length > 25
											? `25 από ${matchingPatients.length} αποτελέσματα`
											: `${matchingPatients.length} αποτελέσματα`}
									</span>
								)}
							</div>
						)}

						{loading ? (
							<p style={{ color: "#64748b", fontSize: "13px", margin: "8px 0" }}>Φόρτωση ασθενών από τη βάση...</p>
						) : !hasSearchOrFilter ? (
							<p style={{ color: "#64748b", fontSize: "13px", padding: "10px 4px", margin: 0 }}>
								Γράψτε στο πεδίο αναζήτησης για να βρείτε ασθενή ({patients.length} καταχωρημένοι).
							</p>
						) : (
							<div
								style={{
									display: "grid",
									gap: "5px",
									maxHeight: "320px",
									overflowY: "auto",
									padding: "6px",
									backgroundColor: "#f8fafc",
									border: "1px solid #cbd5e1",
									borderRadius: "8px"
								}}
							>
								{filteredPatients.map((patient) => {
									const isSelected = patient.id === selectedId;
									const patientBalance = getPatientBalance(patient);
									const primaryPhone = patient.mobilePhone || patient.homePhone || patient.phone || "";

									return (
										<div
											key={patient.id}
											onClick={() => handleSelectPatient(patient)}
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												gap: "6px",
												padding: "8px 10px",
												border: isSelected ? "1.5px solid #0284c7" : "1px solid #e2e8f0",
												backgroundColor: isSelected ? "#f0f9ff" : "#fff",
												borderRadius: "6px",
												cursor: "pointer"
											}}
										>
											<div style={{ minWidth: 0 }}>
												<div style={{ display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }}>
													<strong style={{ fontSize: "13px", color: "#0f172a" }}>{toUpperClean(patient.fullName)}</strong>
													{patient.allergies && (
														<span title={`Αλλεργίες: ${patient.allergies}`} style={{ display: "inline-flex", alignItems: "center", color: "#dc2626" }}>
															<AlertTriangle size={14} />
														</span>
													)}
													{!isDoctorView && patientBalance > 0 && (
														<span style={{ fontSize: "10px", fontWeight: "700", backgroundColor: "#fef3c7", color: "#b45309", padding: "1px 6px", borderRadius: "999px" }}>
															{patientBalance.toFixed(2)}€
														</span>
													)}
												</div>
												{(primaryPhone || patient.address) && (
													<div style={{ fontSize: "12px", color: "#475569", marginTop: "2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
														{primaryPhone ? `Τηλ: ${primaryPhone}` : ""}
														{primaryPhone && patient.address ? " · " : ""}
														{toUpperClean(patient.address)}
													</div>
												)}
											</div>
											{!isDoctorView && (
												<button
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														handleDeletePatient(patient.id);
													}}
													title="Διαγραφή καρτέλας"
													style={{ padding: "4px", background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", flexShrink: 0 }}
												>
													<Trash2 size={15} />
												</button>
											)}
										</div>
									);
								})}

								{matchingPatients.length > 25 && (
									<div style={{ fontSize: "11px", color: "#475569", textAlign: "center", padding: "6px 4px", backgroundColor: "#fffbeb", borderRadius: "6px", border: "1px solid #fde68a" }}>
										Βρέθηκαν {matchingPatients.length} εγγραφές. Προσθέστε μικρό όνομα, τηλέφωνο ή περιοχή για πιο άμεσο φιλτράρισμα.
									</div>
								)}

								{filteredPatients.length === 0 && (
									<p style={{ color: "#64748b", fontSize: "13px", textAlign: "center", padding: "12px 0", margin: 0 }}>
										Δεν βρέθηκαν ασθενείς.
									</p>
								)}
							</div>
						)}
					</div>

					{!isDoctorView && (
						<div style={{ padding: "14px 16px", backgroundColor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "10px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
								<h2 style={{ margin: 0, fontSize: "15px", color: "#92400e", display: "flex", alignItems: "center", gap: "6px" }}>
									<Wallet size={16} />
									Υπόλοιπα Πελατών ({debtors.length})
								</h2>
								<strong style={{ fontSize: "14px", color: "#b45309" }}>{totalClinicReceivables.toFixed(2)} €</strong>
							</div>

							{debtors.length > 1 && (
								<div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
									<button type="button" onClick={() => setDebtSort("amount")} style={chipStyle(debtSort === "amount")}>
										Μεγαλύτερο ποσό
									</button>
									<button type="button" onClick={() => setDebtSort("oldest")} style={chipStyle(debtSort === "oldest")}>
										Παλαιότερη οφειλή
									</button>
								</div>
							)}

							{debtors.length === 0 ? (
								<p style={{ margin: 0, fontSize: "13px", color: "#78350f" }}>
									Κανένας πελάτης δεν έχει ανοιχτό υπόλοιπο αυτή τη στιγμή.
								</p>
							) : (
								<div style={{ display: "grid", gap: "6px", maxHeight: "220px", overflowY: "auto" }}>
									{debtors.map((debtor) => {
										const phone = debtor.mobilePhone || debtor.homePhone || debtor.phone;
										const ageDays = debtor.oldestDebtDate ? daysBetweenIso(debtor.oldestDebtDate, todayStr) : null;
										const ageLabel =
											ageDays === null
												? ""
												: ageDays < 0
												? "Μελλοντική χρέωση"
												: ageDays === 0
												? "Από σήμερα"
												: `Από ${ageDays} ημ.`;
										const ageColor = ageDays !== null && ageDays > 90 ? "#b91c1c" : ageDays !== null && ageDays > 30 ? "#b45309" : "#64748b";
										return (
											<div
												key={debtor.id}
												style={{
													display: "flex",
													alignItems: "center",
													gap: "8px",
													width: "100%",
													boxSizing: "border-box",
													padding: "8px 10px",
													borderRadius: "7px",
													border: debtor.id === selectedId ? "1.5px solid #d97706" : "1px solid #fcd34d",
													backgroundColor: "#fff"
												}}
											>
												<button
													type="button"
													onClick={() => handleSelectPatient(debtor)}
													title="Άνοιγμα καρτέλας"
													style={{ flex: 1, minWidth: 0, textAlign: "left", background: "transparent", border: "none", padding: 0, cursor: "pointer" }}
												>
													<div style={{ fontSize: "13px", fontWeight: "700", color: "#0f172a" }}>{toUpperClean(debtor.fullName)}</div>
													<div style={{ fontSize: "12px", color: "#64748b" }}>
														{phone ? `${phone}` : ""}
														{phone && ageLabel ? " · " : ""}
														{ageLabel && <span style={{ color: ageColor, fontWeight: "600" }}>{ageLabel}</span>}
													</div>
												</button>
												<span style={{ fontSize: "13px", fontWeight: "700", color: "#b45309", whiteSpace: "nowrap" }}>
													{debtor.balance.toFixed(2)} €
												</span>
												{phone && (
													<a
														href={`tel:${String(phone).replace(/[^\d+]/g, "")}`}
														title="Κλήση"
														aria-label={`Κλήση ${toUpperClean(debtor.fullName)}`}
														style={{ display: "inline-flex", padding: "7px", border: "1px solid #e2e8f0", borderRadius: "6px", color: "#475569", backgroundColor: "#fff" }}
													>
														<Phone size={14} />
													</a>
												)}
												<button
													type="button"
													onClick={() => openPayment(debtor.id)}
													style={{ ...primaryButtonStyle, padding: "6px 10px", fontSize: "12px", backgroundColor: "#d97706" }}
												>
													<Euro size={13} />
													Είσπραξη
												</button>
											</div>
										);
									})}
								</div>
							)}
						</div>
					)}

					{!isDoctorView && (
						<div style={{ display: "grid", gap: "10px", padding: "14px 16px", backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px" }}>
							<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
								<Upload size={16} color="#0284c7" />
								<h2 style={{ margin: 0, fontSize: "15px", color: "#0f172a" }}>Εισαγωγή Ασθενών από CSV</h2>
							</div>

							<input
								type="file"
								accept=".csv,text/csv"
								onChange={handleCsvFileChange}
								disabled={importingCsv}
								style={{ fontSize: "12px" }}
							/>

							{csvFileName && (
								<div style={{ fontSize: "12px", color: "#334155" }}>
									Αρχείο: <strong>{csvFileName}</strong> · Έτοιμες εγγραφές: <strong>{stagedCsvPatients.length}</strong>
								</div>
							)}

							{stagedCsvPatients.length > 0 && (
								<>
									<div style={{ maxHeight: "120px", overflowY: "auto", padding: "8px", backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "6px", fontSize: "11px", display: "grid", gap: "4px" }}>
										{stagedCsvPatients.slice(0, 5).map((item, idx) => (
											<div key={idx}>
												<strong>{item.fullName}</strong>
												{item.address ? ` · ${item.address}` : ""}
												{item.mobilePhone ? ` · Κιν: ${item.mobilePhone}` : ""}
												{item.homePhone ? ` · Σταθ: ${item.homePhone}` : ""}
											</div>
										))}
									</div>

									<button
										type="button"
										onClick={handleCommitCsvImport}
										disabled={importingCsv}
										style={primaryButtonStyle}
									>
										{importingCsv
											? `Εισαγωγή ${importProgress.done} / ${importProgress.total}...`
											: `Εισαγωγή ${stagedCsvPatients.length} καρτελών στο Firestore`}
									</button>
								</>
							)}

							{importingCsv && (
								<div style={{ fontSize: "12px", color: "#0369a1", fontWeight: "600" }}>
									Πρόοδος: {importProgress.done} από {importProgress.total}
								</div>
							)}

							{importMessage && (
								<div style={{ fontSize: "12px", color: "#0f172a", backgroundColor: "#e0f2fe", padding: "8px 10px", borderRadius: "6px" }}>
									{importMessage}
								</div>
							)}
						</div>
					)}

					{!isDoctorView && (
						<form onSubmit={handleAddPatient} style={{ display: "grid", gap: "10px", padding: "16px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
							<h2 style={{ margin: "0 0 4px 0", fontSize: "16px", color: "#0f172a" }}>Νέος Ασθενής</h2>
							<input
								type="text"
								placeholder="ΟΝΟΜΑΤΕΠΩΝΥΜΟ ΑΣΘΕΝΗ *"
								value={fullName}
								onChange={(e) => setFullName(toUpperClean(e.target.value))}
								required
								style={inputStyle}
							/>
							<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
								<input
									type="text"
									placeholder="Κινητό τηλέφωνο"
									value={mobilePhone}
									onChange={(e) => setMobilePhone(e.target.value)}
									style={inputStyle}
								/>
								<input
									type="text"
									placeholder="Σταθερό τηλέφωνο"
									value={homePhone}
									onChange={(e) => setHomePhone(e.target.value)}
									style={inputStyle}
								/>
							</div>
							<div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: "8px" }}>
								<input
									type="text"
									placeholder="ΔΙΕΥΘΥΝΣΗ / ΠΕΡΙΟΧΗ"
									value={address}
									onChange={(e) => setAddress(toUpperClean(e.target.value))}
									style={inputStyle}
								/>
								<input
									type="date"
									title="Ημερομηνία Γέννησης (dd-mm-yyyy)"
									value={birthDate}
									onChange={(e) => setBirthDate(e.target.value)}
									style={inputStyle}
								/>
							</div>
							{birthDate && (
								<div style={{ fontSize: "12px", color: "#475569" }}>
									Ημ. γέννησης: <strong>{formatDateGreek(birthDate)}</strong>
								</div>
							)}
							<input
								type="text"
								placeholder="Αλλεργίες (π.χ. Πενικιλίνη, Λάτεξ)"
								value={allergies}
								onChange={(e) => setAllergies(e.target.value)}
								style={inputStyle}
							/>
							<textarea
								placeholder="Ιατρικό ιστορικό / Φαρμακευτική αγωγή"
								value={medicalHistory}
								onChange={(e) => setMedicalHistory(e.target.value)}
								rows={2}
								style={inputStyle}
							/>
							<textarea
								placeholder="Παρατηρήσεις γραμματείας"
								value={notes}
								onChange={(e) => setNotes(e.target.value)}
								rows={2}
								style={inputStyle}
							/>
							<button type="submit" style={primaryButtonStyle}>
								<UserPlus size={18} />
								Προσθήκη Ασθενή
							</button>
						</form>
					)}
				</section>

				{/* Δεξιά Στήλη: Καρτέλα Ασθενή προσαρμοσμένη σε Γραμματεία ή Ιατρό */}
				<section style={{ padding: "20px", border: "1px solid #e2e8f0", borderRadius: "10px", backgroundColor: "#fff", minHeight: "420px" }}>
					{!selectedPatient ? (
						<div style={{ textAlign: "center", color: "#64748b", padding: "80px 16px" }}>
							<FileText size={36} style={{ marginBottom: "8px", opacity: 0.5 }} />
							<p style={{ margin: 0 }}>
								{isDoctorView
									? "Επιλέξτε έναν ασθενή από την αναζήτηση αριστερά για το ιατρικό ιστορικό, τις παρατηρήσεις ιατρού, τις πράξεις και τις ακτινογραφίες του."
									: "Επιλέξτε έναν ασθενή από την αναζήτηση αριστερά ή από τα Υπόλοιπα Πελατών για ραντεβού, χρεώσεις και πληρωμές."}
							</p>
						</div>
					) : isEditing ? (
						<form onSubmit={handleSaveEdit} style={{ display: "grid", gap: "12px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e5e7eb", paddingBottom: "10px" }}>
								<h2 style={{ margin: 0, fontSize: "18px" }}>Επεξεργασία Στοιχείων Ασθενή</h2>
								<button type="button" onClick={() => setIsEditing(false)} style={secondaryButtonStyle}>
									<X size={16} />
									Ακύρωση
								</button>
							</div>

							<label style={labelStyle}>
								Ονοματεπώνυμο (ΚΕΦΑΛΑΙΑ) *
								<input
									type="text"
									value={editForm.fullName}
									onChange={(e) => setEditForm({ ...editForm, fullName: toUpperClean(e.target.value) })}
									required
									style={inputStyle}
								/>
							</label>

							<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
								<label style={labelStyle}>
									Κινητό Τηλέφωνο
									<input
										type="text"
										value={editForm.mobilePhone}
										onChange={(e) => setEditForm({ ...editForm, mobilePhone: e.target.value })}
										style={inputStyle}
									/>
								</label>
								<label style={labelStyle}>
									Σταθερό Τηλέφωνο
									<input
										type="text"
										value={editForm.homePhone}
										onChange={(e) => setEditForm({ ...editForm, homePhone: e.target.value })}
										style={inputStyle}
									/>
								</label>
							</div>

							<div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: "10px" }}>
								<label style={labelStyle}>
									Διεύθυνση (ΚΕΦΑΛΑΙΑ)
									<input
										type="text"
										value={editForm.address}
										onChange={(e) => setEditForm({ ...editForm, address: toUpperClean(e.target.value) })}
										style={inputStyle}
									/>
								</label>
								<label style={labelStyle}>
									Ημερομηνία Γέννησης ({editForm.birthDate ? formatDateGreek(editForm.birthDate) : "dd-mm-yyyy"})
									<input
										type="date"
										value={editForm.birthDate}
										onChange={(e) => setEditForm({ ...editForm, birthDate: e.target.value })}
										style={inputStyle}
									/>
								</label>
							</div>

							<label style={labelStyle}>
								Αλλεργίες
								<input
									type="text"
									placeholder="π.χ. Πενικιλίνη, Αναισθητικά..."
									value={editForm.allergies}
									onChange={(e) => setEditForm({ ...editForm, allergies: e.target.value })}
									style={inputStyle}
								/>
							</label>

							<label style={labelStyle}>
								Ιατρικό Ιστορικό & Φάρμακα
								<textarea
									rows={3}
									value={editForm.medicalHistory}
									onChange={(e) => setEditForm({ ...editForm, medicalHistory: e.target.value })}
									style={inputStyle}
								/>
							</label>

							{!isDoctorView ? (
								<label style={labelStyle}>
									Παρατηρήσεις Γραμματείας
									<textarea
										rows={3}
										value={editForm.notes}
										onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
										style={inputStyle}
									/>
								</label>
							) : (
								<label style={labelStyle}>
									Παρατηρήσεις Ιατρού (Κλινικές Σημειώσεις)
									<textarea
										rows={4}
										placeholder="Κλινικές παρατηρήσεις, διάγνωση, οδηγίες ή πλάνο θεραπείας του γιατρού..."
										value={editForm.doctorNotes}
										onChange={(e) => setEditForm({ ...editForm, doctorNotes: e.target.value })}
										style={inputStyle}
									/>
								</label>
							)}

							<button type="submit" style={primaryButtonStyle}>
								<Save size={18} />
								Αποθήκευση Αλλαγών
							</button>
						</form>
					) : (
						<div style={{ display: "grid", gap: "20px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #e5e7eb", paddingBottom: "12px" }}>
								<div>
									<h2 style={{ margin: 0, fontSize: "20px", color: "#0f172a" }}>{toUpperClean(selectedPatient.fullName)}</h2>
									<div style={{ display: "flex", flexWrap: "wrap", gap: "14px", marginTop: "6px", fontSize: "14px", color: "#475569" }}>
										<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
											<Smartphone size={14} /> Κιν: {selectedPatient.mobilePhone || "—"}
										</span>
										<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
											<Phone size={14} /> Σταθ: {selectedPatient.homePhone || "—"}
										</span>
										{selectedPatient.address && (
											<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
												<MapPin size={14} /> {toUpperClean(selectedPatient.address)}
											</span>
										)}
										<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
											<Calendar size={14} /> {selectedPatient.birthDate ? formatDateGreek(selectedPatient.birthDate) : "Χωρίς ημ. γέννησης"}
										</span>
									</div>
								</div>
								<button type="button" onClick={handleStartEdit} style={secondaryButtonStyle}>
									<Edit3 size={16} />
									Επεξεργασία Στοιχείων
								</button>
							</div>

							{isDoctorView && (
								<div style={{ display: "grid", gap: "12px" }}>
									<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" }}>
										<div
											style={{
												padding: "10px 12px",
												borderRadius: "8px",
												backgroundColor: selectedPatient.allergies ? "#fef2f2" : "#f8fafc",
												border: selectedPatient.allergies ? "1px solid #fecaca" : "1px solid #e2e8f0"
											}}
										>
											<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", fontSize: "13px", color: selectedPatient.allergies ? "#b91c1c" : "#475569", marginBottom: "4px" }}>
												<AlertTriangle size={15} />
												Αλλεργίες
											</div>
											<div style={{ fontSize: "13px", color: selectedPatient.allergies ? "#7f1d1d" : "#64748b" }}>
												{selectedPatient.allergies || "Καμία γνωστή αλλεργία."}
											</div>
										</div>

										<div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}>
											<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", fontSize: "13px", color: "#0f172a", marginBottom: "4px" }}>
												<HeartPulse size={15} color="#0f766e" />
												Ιατρικό Ιστορικό
											</div>
											<div style={{ fontSize: "13px", color: "#334155", whiteSpace: "pre-wrap" }}>
												{selectedPatient.medicalHistory || "Χωρίς καταχωρημένο ιστορικό."}
											</div>
										</div>
									</div>

									<div style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "#f0fdfa", border: "1px solid #99f6e4" }}>
										<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
											<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", fontSize: "14px", color: "#0f766e" }}>
												<Stethoscope size={16} />
												Παρατηρήσεις Ιατρού
											</div>
											<button type="button" onClick={handleStartEdit} style={secondaryButtonStyle}>
												<Edit3 size={13} />
												Επεξεργασία
											</button>
										</div>
										<div style={{ fontSize: "13px", color: "#134e4a", whiteSpace: "pre-wrap" }}>
											{selectedPatient.doctorNotes || "Δεν έχουν καταχωρηθεί παρατηρήσεις από τον ιατρό."}
										</div>
									</div>
								</div>
							)}

							{!isDoctorView && selectedPatient.notes && (
								<div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}>
									<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", fontSize: "13px", color: "#0f172a", marginBottom: "4px" }}>
										<FileText size={15} color="#0284c7" />
										Παρατηρήσεις Γραμματείας
									</div>
									<div style={{ fontSize: "13px", color: "#334155", whiteSpace: "pre-wrap" }}>
										{selectedPatient.notes}
									</div>
								</div>
							)}

							{!isDoctorView && (
								<>
									<div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
										<div style={statBoxStyle}>
											<span style={{ fontSize: "12px", color: "#64748b" }}>Σύνολο Χρεώσεων</span>
											<strong style={{ fontSize: "18px", color: "#0f172a" }}>{totalCharged.toFixed(2)} €</strong>
										</div>
										<div style={statBoxStyle}>
											<span style={{ fontSize: "12px", color: "#64748b" }}>Εξοφλημένα</span>
											<strong style={{ fontSize: "18px", color: "#15803d" }}>{totalPaid.toFixed(2)} €</strong>
										</div>
										<div style={{ ...statBoxStyle, backgroundColor: balance > 0 ? "#fffbeb" : "#f8fafc", borderColor: balance > 0 ? "#fde68a" : "#e2e8f0" }}>
											<span style={{ fontSize: "12px", color: "#64748b" }}>Χρωστάει / Υπόλοιπο</span>
											<strong style={{ fontSize: "18px", color: balance > 0 ? "#b45309" : "#0f172a" }}>{balance.toFixed(2)} €</strong>
										</div>
									</div>

							<div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
								{balance > 0.004 && (
									<button type="button" onClick={() => openPayment(selectedPatient.id)} style={{ ...primaryButtonStyle, backgroundColor: "#d97706", fontSize: "13px" }}>
										<Euro size={15} />
										Είσπραξη ({balance.toFixed(2)} €)
									</button>
								)}
								<button type="button" onClick={() => openNewAppt({ patientId: selectedPatient.id })} style={secondaryButtonStyle}>
									<CalendarClock size={14} />
									Νέο ραντεβού
								</button>
								<button type="button" onClick={() => printPatientStatement(selectedPatient)} style={secondaryButtonStyle}>
									<FileText size={14} />
									Εκτύπωση κατάστασης
								</button>
							</div>

							{(paymentHistory.list.length > 0 || paymentHistory.legacy > 0) && (
								<details style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "8px 12px", backgroundColor: "#fff" }}>
									<summary style={{ cursor: "pointer", fontSize: "13px", fontWeight: "600", color: "#0f172a" }}>
										Ιστορικό πληρωμών ({paymentHistory.list.length})
									</summary>
									<div style={{ display: "grid", gap: "6px", marginTop: "8px" }}>
										{paymentHistory.list.map((entry) => (
											<div
												key={entry.key}
												style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", fontSize: "13px", padding: "6px 8px", borderRadius: "6px", backgroundColor: "#f8fafc" }}
											>
												<div>
													<strong>{entry.amount.toFixed(2)} €</strong> · {entry.method || "—"} · {formatDateTimeGreek(entry.date)}
													<div style={{ fontSize: "12px", color: "#64748b" }}>
														{entry.items.join(", ")}
														{entry.note ? ` — ${entry.note}` : ""}
													</div>
												</div>
												<button type="button" onClick={() => printPaymentReceipt(selectedPatient, entry)} style={secondaryButtonStyle}>
													<FileText size={13} />
													Βεβαίωση
												</button>
											</div>
										))}
										{paymentHistory.legacy > 0 && (
											<div style={{ fontSize: "12px", color: "#64748b" }}>
												+ {paymentHistory.legacy.toFixed(2)} € από παλαιότερες καταχωρήσεις χωρίς ημερομηνία πληρωμής.
											</div>
										)}
									</div>
								</details>
							)}

									<form onSubmit={handleAddVisit} style={{ display: "grid", gap: "12px", padding: "14px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px" }}>
										<h3 style={{ margin: 0, fontSize: "15px", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
											<PlusCircle size={17} color="#0284c7" />
											Νέο Ραντεβού / Θεραπεία & Χρέωση ({formatDateTimeGreek(visitDate)})
										</h3>

										<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "8px" }}>
											<div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "8px" }}>
												<label style={labelStyle}>
													Ημερομηνία (dd-mm-yyyy) *
													<input
														type="text"
														inputMode="numeric"
														placeholder="dd-mm-yyyy"
														value={visitDateInput}
														onChange={(e) => {
															const nextVal = e.target.value;
															setVisitDateInput(nextVal);
															const parsedIso = ddMmYyyyToIsoDate(nextVal);
															if (parsedIso) {
																const currentTime = normalizeTimeToHHMM(visitTimeInput);
																setVisitDate(`${parsedIso}T${currentTime}`);
															}
														}}
														onBlur={() => {
															const parsedIso = ddMmYyyyToIsoDate(visitDateInput);
															if (parsedIso) {
																setVisitDateInput(isoDateToDdMmYyyy(parsedIso));
																const currentTime = normalizeTimeToHHMM(visitTimeInput);
																setVisitDate(`${parsedIso}T${currentTime}`);
															} else {
																setVisitDateInput(isoDateToDdMmYyyy(selectedVisitDatePart));
															}
														}}
														required
														style={inputStyle}
													/>
												</label>

												<label style={labelStyle}>
													Ώρα (24ωρη) *
													<input
														type="text"
														inputMode="numeric"
														placeholder="HH:mm"
														value={visitTimeInput}
														onChange={(e) => {
															const nextTime = e.target.value;
															setVisitTimeInput(nextTime);
															if (/^\d{1,2}:\d{2}$/.test(nextTime.trim())) {
																const cleanTime = normalizeTimeToHHMM(nextTime);
																setVisitDate(`${selectedVisitDatePart}T${cleanTime}`);
															}
														}}
														onBlur={() => {
															const cleanTime = normalizeTimeToHHMM(visitTimeInput);
															setVisitTimeInput(cleanTime);
															setVisitDate(`${selectedVisitDatePart}T${cleanTime}`);
														}}
														required
														style={inputStyle}
													/>
												</label>
											</div>

											<label style={labelStyle}>
												Θεραπεία / Πράξη *
												<input
													type="text"
													list="treatment-presets"
													placeholder="π.χ. Έμφραξη ρητίνης"
													value={treatment}
													onChange={(e) => setTreatment(e.target.value)}
													required
													style={inputStyle}
												/>
												<datalist id="treatment-presets">
													{TREATMENT_PRESETS.map((item) => (
														<option key={item} value={item} />
													))}
												</datalist>
											</label>

											<label style={labelStyle}>
												Δόντι (προαιρ.)
												<input
													type="text"
													placeholder="π.χ. 16 ή 21-22"
													value={tooth}
													onChange={(e) => setTooth(e.target.value)}
													style={inputStyle}
												/>
											</label>
										</div>

										<div style={{ padding: "10px 12px", backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px", display: "grid", gap: "8px" }}>
											<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
												<span style={{ fontSize: "12px", fontWeight: "700", color: "#0f172a" }}>
													Διαθεσιμότητα 7 Ημερών (κλικ για επιλογή ημέρας)
												</span>
												<div style={{ display: "flex", gap: "4px" }}>
													<button
														type="button"
														onClick={() => setWeekAnchor("today")}
														style={{
															...secondaryButtonStyle,
															padding: "4px 8px",
															fontSize: "11px",
															backgroundColor: weekAnchor === "today" ? "#0284c7" : "#f1f5f9",
															color: weekAnchor === "today" ? "#fff" : "#0f172a",
															borderColor: weekAnchor === "today" ? "#0284c7" : "#cbd5e1"
														}}
													>
														Από σήμερα
													</button>
													<button
														type="button"
														onClick={() => setWeekAnchor("selected")}
														style={{
															...secondaryButtonStyle,
															padding: "4px 8px",
															fontSize: "11px",
															backgroundColor: weekAnchor === "selected" ? "#0284c7" : "#f1f5f9",
															color: weekAnchor === "selected" ? "#fff" : "#0f172a",
															borderColor: weekAnchor === "selected" ? "#0284c7" : "#cbd5e1"
														}}
													>
														Από επιλεγμένη
													</button>
												</div>
											</div>

											<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(105px, 1fr))", gap: "6px" }}>
												{nextSevenDays.map((dayItem) => {
													const isPicked = dayItem.iso === selectedVisitDatePart;
													return (
														<button
															key={dayItem.iso}
															type="button"
															onClick={() => handlePickDay(dayItem.iso)}
															style={{
																display: "grid",
																gap: "2px",
																padding: "7px 8px",
																borderRadius: "7px",
																border: isPicked ? "1.5px solid #0284c7" : "1px solid #e2e8f0",
																backgroundColor: isPicked ? "#f0f9ff" : "#f8fafc",
																cursor: "pointer",
																textAlign: "left"
															}}
														>
															<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", color: "#64748b" }}>
																<span>{dayItem.weekday}</span>
																{dayItem.iso === todayStr && (
																	<span style={{ color: "#0284c7", fontWeight: "700" }}>Σήμερα</span>
																)}
															</div>
															<strong style={{ fontSize: "12px", color: "#0f172a" }}>
																{formatDateGreek(dayItem.iso)}
															</strong>
															<span style={{ fontSize: "11px", fontWeight: "700", color: dayItem.freeCount > 0 ? "#15803d" : "#b45309" }}>
																{dayItem.freeCount} κενά · {dayItem.bookedCount} κλεισμένα
															</span>
														</button>
													);
												})}
											</div>
										</div>

										<div style={{ padding: "10px 12px", backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px", display: "grid", gap: "8px" }}>
											<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
												<span style={{ fontSize: "12px", fontWeight: "700", color: "#0f172a" }}>
													Κενά & κλεισμένα στις {formatDateGreek(selectedVisitDatePart)} ({selectedDayFreeSlots.length} ελεύθερα)
												</span>
												<span style={{ fontSize: "11px", color: "#64748b" }}>
													Ωράριο {formatMinutesToHHMM(CLINIC_HOURS.startHour * 60 + CLINIC_HOURS.startMinute)}–{formatMinutesToHHMM(CLINIC_HOURS.endHour * 60 + CLINIC_HOURS.endMinute)} (ανά {CLINIC_HOURS.stepMinutes}')
												</span>
											</div>

											{selectedDayAppointments.length > 0 && (
												<div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
													{selectedDayAppointments.map((appt) => (
														<span
															key={`${appt.patientId}-${appt.id}`}
															style={{
																fontSize: "11px",
																padding: "3px 8px",
																borderRadius: "6px",
																backgroundColor: "#fef2f2",
																border: "1px solid #fecaca",
																color: "#991b1b",
																fontWeight: "600"
															}}
														>
															{formatDateTimeGreek(appt.date).split(" ")[1] || ""} · {toUpperClean(appt.patientName)} ({appt.treatment})
														</span>
													))}
												</div>
											)}

											<div style={{ display: "flex", flexWrap: "wrap", gap: "5px", maxHeight: "96px", overflowY: "auto" }}>
												{selectedDaySlots.map((slot) => {
													const isCurrentPicked =
														selectedVisitMinutes !== null && Math.abs(selectedVisitMinutes - slot.minutes) < 1;
													return (
														<button
															key={slot.label}
															type="button"
															disabled={slot.isBusy}
															onClick={() => handlePickSlotTime(slot.label)}
															title={slot.isBusy ? "Κατειλημμένη ώρα" : `Επιλογή ${slot.label}`}
															style={{
																padding: "4px 8px",
																borderRadius: "6px",
																fontSize: "12px",
																fontWeight: "600",
																border: isCurrentPicked
																	? "1.5px solid #0284c7"
																	: slot.isBusy
																	? "1px solid #e2e8f0"
																	: "1px solid #bbf7d0",
																backgroundColor: slot.isBusy
																	? "#f1f5f9"
																	: isCurrentPicked
																	? "#0284c7"
																	: "#f0fdf4",
																color: slot.isBusy
																	? "#94a3b8"
																	: isCurrentPicked
																	? "#fff"
																	: "#166534",
																cursor: slot.isBusy ? "not-allowed" : "pointer",
																textDecoration: slot.isBusy ? "line-through" : "none"
															}}
														>
															{slot.label}
														</button>
													);
												})}
											</div>

											{hasTimeOverlapWarning && (
												<div style={{ padding: "7px 10px", borderRadius: "6px", backgroundColor: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
													<AlertTriangle size={14} />
													Υπάρχει ήδη καταχωρημένο ραντεβού κοντά σε αυτή την ώρα ({formatDateTimeGreek(visitDate)}).
												</div>
											)}
										</div>

										<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "8px" }}>
											<label style={labelStyle}>
												Κατάσταση
												<select value={status} onChange={(e) => setStatus(e.target.value)} style={inputStyle}>
													<option value="Προγραμματισμένο">Προγραμματισμένο</option>
													<option value="Ολοκληρώθηκε">Ολοκληρώθηκε</option>
													<option value="Ακυρώθηκε">Ακυρώθηκε</option>
												</select>
											</label>

											<label style={labelStyle}>
												Κόστος (€)
												<input
													type="number"
													min="0"
													step="0.01"
													placeholder="0.00"
													value={cost}
													onChange={(e) => setCost(e.target.value)}
													style={inputStyle}
												/>
											</label>

											<label style={labelStyle}>
												Πληρώθηκε (€)
												<input
													type="number"
													min="0"
													step="0.01"
													placeholder="0.00"
													value={paid}
													onChange={(e) => setPaid(e.target.value)}
													style={inputStyle}
												/>
											</label>
										</div>

										<input
											type="text"
											placeholder="Σημειώσεις πράξης (π.χ. υλικό, επόμενο στάδιο θεραπείας)"
											value={visitNotes}
											onChange={(e) => setVisitNotes(e.target.value)}
											style={inputStyle}
										/>

										<button type="submit" style={primaryButtonStyle}>
											<PlusCircle size={17} />
											Καταχώρηση στην Καρτέλα
										</button>
									</form>
								</>
							)}

							<div>
								<h3 style={{ margin: "0 0 10px 0", fontSize: "16px", color: "#0f172a" }}>
									{isDoctorView
										? `Ιστορικό Κλινικών Πράξεων (${patientVisits.length})`
										: `Ιστορικό Ραντεβού, Χρεώσεων & Πληρωμών (${patientVisits.length})`}
								</h3>

								{patientVisits.length === 0 ? (
									<p style={{ color: "#64748b", fontSize: "14px", margin: 0 }}>
										Δεν έχουν καταχωρηθεί επισκέψεις ή πράξεις για αυτόν τον ασθενή.
									</p>
								) : (
									<div style={{ display: "grid", gap: "8px" }}>
										{patientVisits.map((visit) => {
											const vCost = Number(visit.cost) || 0;
											const vPaid = Number(visit.paid) || 0;
											const vDue = vCost - vPaid;
											const formattedDateTime = formatDateTimeGreek(visit.date);
											const isEditingThisVisit = !isDoctorView && editingVisitId === visit.id;

											const badgeStyle =
												visit.status === "Ολοκληρώθηκε"
													? { backgroundColor: "#dcfce7", color: "#166534" }
													: visit.status === "Ακυρώθηκε"
													? { backgroundColor: "#fee2e2", color: "#991b1b" }
													: { backgroundColor: "#e0f2fe", color: "#075985" };

											if (isEditingThisVisit) {
												return (
													<form
														key={visit.id}
														onSubmit={(e) => handleSaveVisitEdit(e, visit.id)}
														style={{
															display: "grid",
															gap: "8px",
															padding: "12px",
															border: "2px solid #0284c7",
															borderRadius: "8px",
															backgroundColor: "#f0f9ff"
														}}
													>
														<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px" }}>
															<div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "8px" }}>
																<label style={labelStyle}>
																	Ημερομηνία (dd-mm-yyyy)
																	<input
																		type="text"
																		inputMode="numeric"
																		placeholder="dd-mm-yyyy"
																		value={visitEditForm.dateInput}
																		onChange={(e) =>
																			setVisitEditForm({ ...visitEditForm, dateInput: e.target.value })
																		}
																		onBlur={() => {
																			const parsedIso = ddMmYyyyToIsoDate(visitEditForm.dateInput);
																			if (parsedIso) {
																				setVisitEditForm({
																					...visitEditForm,
																					dateInput: isoDateToDdMmYyyy(parsedIso)
																				});
																			}
																		}}
																		style={inputStyle}
																	/>
																</label>
																<label style={labelStyle}>
																	Ώρα (24ωρη)
																	<input
																		type="text"
																		inputMode="numeric"
																		placeholder="HH:mm"
																		value={visitEditForm.timeInput}
																		onChange={(e) =>
																			setVisitEditForm({ ...visitEditForm, timeInput: e.target.value })
																		}
																		onBlur={() =>
																			setVisitEditForm({
																				...visitEditForm,
																				timeInput: normalizeTimeToHHMM(visitEditForm.timeInput)
																			})
																		}
																		style={inputStyle}
																	/>
																</label>
															</div>
															<label style={labelStyle}>
																Θεραπεία / Πράξη *
																<input
																	type="text"
																	value={visitEditForm.treatment}
																	onChange={(e) => setVisitEditForm({ ...visitEditForm, treatment: e.target.value })}
																	required
																	style={inputStyle}
																/>
															</label>
															<label style={labelStyle}>
																Δόντι
																<input
																	type="text"
																	value={visitEditForm.tooth}
																	onChange={(e) => setVisitEditForm({ ...visitEditForm, tooth: e.target.value })}
																	style={inputStyle}
																/>
															</label>
														</div>

														<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "8px" }}>
															<label style={labelStyle}>
																Κατάσταση
																<select
																	value={visitEditForm.status}
																	onChange={(e) => setVisitEditForm({ ...visitEditForm, status: e.target.value })}
																	style={inputStyle}
																>
																	<option value="Προγραμματισμένο">Προγραμματισμένο</option>
																	<option value="Ολοκληρώθηκε">Ολοκληρώθηκε</option>
																	<option value="Ακυρώθηκε">Ακυρώθηκε</option>
																</select>
															</label>
															<label style={labelStyle}>
																Χρέωση (€)
																<input
																	type="number"
																	min="0"
																	step="0.01"
																	value={visitEditForm.cost}
																	onChange={(e) => setVisitEditForm({ ...visitEditForm, cost: e.target.value })}
																	style={inputStyle}
																/>
															</label>
															<label style={labelStyle}>
																Πληρώθηκε (€)
																<input
																	type="number"
																	min="0"
																	step="0.01"
																	value={visitEditForm.paid}
																	onChange={(e) => setVisitEditForm({ ...visitEditForm, paid: e.target.value })}
																	style={inputStyle}
																/>
															</label>
														</div>

														<input
															type="text"
															placeholder="Σημειώσεις πράξης"
															value={visitEditForm.notes}
															onChange={(e) => setVisitEditForm({ ...visitEditForm, notes: e.target.value })}
															style={inputStyle}
														/>

														<div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
															<button type="button" onClick={() => setEditingVisitId(null)} style={secondaryButtonStyle}>
																<X size={14} />
																Ακύρωση
															</button>
															<button type="submit" style={{ ...primaryButtonStyle, padding: "7px 12px", fontSize: "12px" }}>
																<Save size={14} />
																Αποθήκευση Χρέωσης/Πίστωσης
															</button>
														</div>
													</form>
												);
											}

											return (
												<div
													key={visit.id}
													style={{
														display: "flex",
														justifyContent: "space-between",
														alignItems: "center",
														flexWrap: "wrap",
														gap: "10px",
														padding: "12px",
														border: "1px solid #e2e8f0",
														borderRadius: "8px",
														backgroundColor: "#fff"
													}}
												>
													<div style={{ display: "grid", gap: "4px" }}>
														<div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
															<strong style={{ fontSize: "15px", color: "#0f172a" }}>{visit.treatment}</strong>
															{visit.tooth && (
																<span style={{ fontSize: "12px", fontWeight: "600", backgroundColor: "#f1f5f9", color: "#334155", padding: "2px 7px", borderRadius: "6px" }}>
																	Δόντι: {visit.tooth}
																</span>
															)}
															<span style={{ fontSize: "12px", fontWeight: "600", padding: "2px 8px", borderRadius: "999px", ...badgeStyle }}>
																{visit.status}
															</span>
														</div>

														<div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", fontSize: "13px", color: "#475569" }}>
															<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
																<Clock size={13} /> {formattedDateTime}
															</span>
															{!isDoctorView && (
																<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
																	<Euro size={13} /> Χρέωση: <strong>{vCost.toFixed(2)}€</strong> | Πληρώθηκε: <strong>{vPaid.toFixed(2)}€</strong>
																	{vDue > 0 && (
																		<span style={{ color: "#b45309", fontWeight: "600" }}>
																			(Υπόλοιπο: {vDue.toFixed(2)}€)
																		</span>
																	)}
																</span>
															)}
														</div>

														{visit.notes && (
															<div style={{ fontSize: "13px", color: "#64748b" }}>{visit.notes}</div>
														)}
													</div>

													{!isDoctorView && (
														<div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
															<button
																type="button"
																onClick={() => handleStartVisitEdit(visit)}
																title="Επεξεργασία χρέωσης / πίστωσης"
																style={secondaryButtonStyle}
															>
																<Edit3 size={14} />
																Επεξεργασία
															</button>
															{(visit.status !== "Ολοκληρώθηκε" || vDue > 0) && (
																<button
																	type="button"
																	onClick={() => handleCompleteAndPayVisit(visit.id)}
																	title="Σήμανση ως Ολοκληρώθηκε & Εξοφλήθηκε"
																	style={{ ...secondaryButtonStyle, color: "#166534", backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }}
																>
																	<CheckCircle2 size={15} />
																	Ολοκλήρωση & Εξόφληση
																</button>
															)}
															<button
																type="button"
																onClick={() => handleDeleteVisit(visit.id)}
																title="Διαγραφή εγγραφής"
																style={{ padding: "7px", background: "transparent", border: "1px solid #e2e8f0", borderRadius: "6px", color: "#94a3b8", cursor: "pointer" }}
															>
																<Trash2 size={15} />
															</button>
														</div>
													)}
												</div>
											);
										})}
									</div>
								)}
							</div>

							{isDoctorView && (
								<div style={{ borderTop: "1px solid #e5e7eb", paddingTop: "18px" }}>
									<h3 style={{ margin: "0 0 10px 0", fontSize: "16px", color: "#0f172a", display: "flex", alignItems: "center", gap: "7px" }}>
										<ScanLine size={18} color="#0f766e" />
										Ακτινογραφίες Ασθενή ({patientXrays.length})
									</h3>

									<form onSubmit={handleAddXray} style={{ display: "grid", gap: "10px", padding: "14px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", marginBottom: "12px" }}>
										<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "8px" }}>
											<label style={labelStyle}>
												Είδος Ακτινογραφίας *
												<select value={xrayType} onChange={(e) => setXrayType(e.target.value)} style={inputStyle}>
													{XRAY_TYPES.map((type) => (
														<option key={type} value={type}>
															{type}
														</option>
													))}
												</select>
											</label>

											<label style={labelStyle}>
												Δόντι (προαιρ.)
												<input
													type="text"
													placeholder="π.χ. 36 ή Άνω Γνάθος"
													value={xrayTooth}
													onChange={(e) => setXrayTooth(e.target.value)}
													style={inputStyle}
												/>
											</label>

											<label style={labelStyle}>
												Ημερομηνία ({formatDateGreek(xrayDate) || "dd-mm-yyyy"})
												<input
													type="date"
													value={xrayDate}
													onChange={(e) => setXrayDate(e.target.value)}
													required
													style={inputStyle}
												/>
											</label>
										</div>

										<label style={labelStyle}>
											Link Ακτινογραφίας (URL) *
											<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
												<Link2 size={16} color="#64748b" />
												<input
													type="text"
													placeholder="https://... (σύνδεσμος αρχείου / Drive / συστήματος απεικόνισης)"
													value={xrayUrl}
													onChange={(e) => setXrayUrl(e.target.value)}
													required
													style={inputStyle}
												/>
											</div>
										</label>

										<input
											type="text"
											placeholder="Σημειώσεις ακτινογραφίας (π.χ. ακρορριζική αλλοίωση, έλεγχος εμφυτεύματος)"
											value={xrayNotes}
											onChange={(e) => setXrayNotes(e.target.value)}
											style={inputStyle}
										/>

										<button type="submit" style={{ ...primaryButtonStyle, backgroundColor: "#0f766e" }}>
											<PlusCircle size={17} />
											Καταχώρηση Ακτινογραφίας
										</button>
									</form>

									{patientXrays.length === 0 ? (
										<p style={{ color: "#64748b", fontSize: "14px", margin: 0 }}>
											Δεν έχουν καταχωρηθεί ακτινογραφίες για αυτόν τον ασθενή.
										</p>
									) : (
										<div style={{ display: "grid", gap: "8px" }}>
											{patientXrays.map((xray) => {
												const isEditingThisXray = editingXrayId === xray.id;

												if (isEditingThisXray) {
													return (
														<form
															key={xray.id}
															onSubmit={(e) => handleSaveXrayEdit(e, xray.id)}
															style={{
																display: "grid",
																gap: "8px",
																padding: "12px",
																border: "2px solid #0f766e",
																borderRadius: "8px",
																backgroundColor: "#f0fdfa"
															}}
														>
															<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px" }}>
																<label style={labelStyle}>
																	Είδος Ακτινογραφίας *
																	<select
																		value={xrayEditForm.type}
																		onChange={(e) => setXrayEditForm({ ...xrayEditForm, type: e.target.value })}
																		style={inputStyle}
																	>
																		{XRAY_TYPES.map((type) => (
																			<option key={type} value={type}>
																				{type}
																			</option>
																		))}
																	</select>
																</label>

																<label style={labelStyle}>
																	Δόντι
																	<input
																		type="text"
																		value={xrayEditForm.tooth}
																		onChange={(e) => setXrayEditForm({ ...xrayEditForm, tooth: e.target.value })}
																		style={inputStyle}
																	/>
																</label>

																<label style={labelStyle}>
																	Ημερομηνία ({formatDateGreek(xrayEditForm.date) || "dd-mm-yyyy"})
																	<input
																		type="date"
																		value={xrayEditForm.date}
																		onChange={(e) => setXrayEditForm({ ...xrayEditForm, date: e.target.value })}
																		required
																		style={inputStyle}
																	/>
																</label>
															</div>

															<label style={labelStyle}>
																Link Ακτινογραφίας (URL) *
																<input
																	type="text"
																	value={xrayEditForm.url}
																	onChange={(e) => setXrayEditForm({ ...xrayEditForm, url: e.target.value })}
																	required
																	style={inputStyle}
																/>
															</label>

															<input
																type="text"
																placeholder="Σημειώσεις ακτινογραφίας"
																value={xrayEditForm.notes}
																onChange={(e) => setXrayEditForm({ ...xrayEditForm, notes: e.target.value })}
																style={inputStyle}
															/>

															<div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
																<button type="button" onClick={() => setEditingXrayId(null)} style={secondaryButtonStyle}>
																	<X size={14} />
																	Ακύρωση
																</button>
																<button type="submit" style={{ ...primaryButtonStyle, backgroundColor: "#0f766e", padding: "7px 12px", fontSize: "12px" }}>
																	<Save size={14} />
																	Αποθήκευση Ακτινογραφίας
																</button>
															</div>
														</form>
													);
												}

												return (
													<div
														key={xray.id}
														style={{
															display: "flex",
															justifyContent: "space-between",
															alignItems: "center",
															flexWrap: "wrap",
															gap: "10px",
															padding: "12px",
															border: "1px solid #e2e8f0",
															borderRadius: "8px",
															backgroundColor: "#fff"
														}}
													>
														<div style={{ display: "grid", gap: "4px" }}>
															<div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
																<strong style={{ fontSize: "14px", color: "#0f172a" }}>{xray.type}</strong>
																{xray.tooth && (
																	<span style={{ fontSize: "12px", fontWeight: "600", backgroundColor: "#f1f5f9", color: "#334155", padding: "2px 7px", borderRadius: "6px" }}>
																		Δόντι: {xray.tooth}
																	</span>
																)}
																<span style={{ fontSize: "12px", fontWeight: "600", backgroundColor: "#ccfbf1", color: "#0f766e", padding: "2px 8px", borderRadius: "999px" }}>
																	{formatDateGreek(xray.date)}
																</span>
															</div>

															<div style={{ fontSize: "12px", color: "#475569", wordBreak: "break-all" }}>
																{xray.url}
															</div>

															{xray.notes && (
																<div style={{ fontSize: "13px", color: "#64748b" }}>{xray.notes}</div>
															)}
														</div>

														<div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
															<a
																href={xray.url}
																target="_blank"
																rel="noopener noreferrer"
																style={{ ...secondaryButtonStyle, textDecoration: "none" }}
															>
																<ExternalLink size={14} />
																Άνοιγμα
															</a>
															<button
																type="button"
																onClick={() => handleStartXrayEdit(xray)}
																title="Επεξεργασία ακτινογραφίας"
																style={secondaryButtonStyle}
															>
																<Edit3 size={14} />
																Επεξεργασία
															</button>
															<button
																type="button"
																onClick={() => handleDeleteXray(xray.id)}
																title="Διαγραφή ακτινογραφίας"
																style={{ padding: "7px", background: "transparent", border: "1px solid #e2e8f0", borderRadius: "6px", color: "#94a3b8", cursor: "pointer" }}
															>
																<Trash2 size={15} />
															</button>
														</div>
													</div>
												);
											})}
										</div>
									)}
								</div>
							)}
						</div>
					)}
				</section>
			</div>

			{apptModalOpen &&
				renderModal({
					title: "Νέο ραντεβού",
					onClose: closeApptModal,
					maxWidth: 560,
					children: (
						<form onSubmit={handleSaveQuickAppt} style={{ display: "grid", gap: "14px" }}>
							<div style={{ display: "grid", gap: "6px" }}>
								<span style={labelStyle}>Ασθενής</span>
								{qaSelectedPatient ? (
									<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", padding: "8px 10px", borderRadius: "8px", backgroundColor: "#f0f9ff", border: "1px solid #bae6fd" }}>
										<div>
											<strong style={{ fontSize: "14px", color: "#0f172a" }}>{toUpperClean(qaSelectedPatient.fullName)}</strong>
											<div style={{ fontSize: "12px", color: "#64748b" }}>
												{qaSelectedPatient.mobilePhone || qaSelectedPatient.homePhone || qaSelectedPatient.phone || "Χωρίς τηλέφωνο"}
											</div>
										</div>
										<button type="button" onClick={() => setQa((prev) => ({ ...prev, patientId: null }))} style={secondaryButtonStyle}>
											Αλλαγή
										</button>
									</div>
								) : qa.newPatientMode ? (
									<div style={{ display: "grid", gap: "8px" }}>
										<div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: "8px" }}>
											<input
												autoFocus
												value={qa.newName}
												onChange={(e) => setQa((prev) => ({ ...prev, newName: toUpperClean(e.target.value) }))}
												placeholder="ΟΝΟΜΑΤΕΠΩΝΥΜΟ *"
												style={inputStyle}
											/>
											<input
												value={qa.newPhone}
												onChange={(e) => setQa((prev) => ({ ...prev, newPhone: e.target.value }))}
												placeholder="Τηλέφωνο"
												inputMode="tel"
												style={inputStyle}
											/>
										</div>
										<button
											type="button"
											onClick={() => setQa((prev) => ({ ...prev, newPatientMode: false }))}
											style={{ ...secondaryButtonStyle, justifySelf: "start" }}
										>
											← Αναζήτηση υπάρχοντος ασθενή
										</button>
									</div>
								) : (
									<div style={{ display: "grid", gap: "6px" }}>
										<input
											autoFocus
											value={qa.patientQuery}
											onChange={(e) => setQa((prev) => ({ ...prev, patientQuery: e.target.value }))}
											placeholder="Αναζήτηση ασθενή: όνομα ή τηλέφωνο..."
											style={inputStyle}
										/>
										{qaMatches.map((p) => (
											<button
												key={p.id}
												type="button"
												onClick={() => setQa((prev) => ({ ...prev, patientId: p.id, patientQuery: "" }))}
												style={{ display: "flex", justifyContent: "space-between", gap: "8px", textAlign: "left", padding: "7px 10px", borderRadius: "6px", border: "1px solid #e2e8f0", backgroundColor: "#fff", cursor: "pointer", fontSize: "13px" }}
											>
												<strong style={{ color: "#0f172a" }}>{toUpperClean(p.fullName)}</strong>
												<span style={{ color: "#64748b" }}>{p.mobilePhone || p.homePhone || p.phone || ""}</span>
											</button>
										))}
										{qaQueryFolded.length >= 2 && qaMatches.length === 0 && (
											<div style={{ fontSize: "12px", color: "#64748b" }}>Δεν βρέθηκε ασθενής με αυτά τα στοιχεία.</div>
										)}
										<button
											type="button"
											onClick={() =>
												setQa((prev) => {
													const q = prev.patientQuery.trim();
													const isPhone = q.replace(/\D/g, "").length >= 3 && !/[A-Za-zΑ-Ωα-ωΆ-ώ]/.test(q);
													return {
														...prev,
														newPatientMode: true,
														newName: isPhone ? "" : toUpperClean(q),
														newPhone: isPhone ? q : ""
													};
												})
											}
											style={{ ...secondaryButtonStyle, justifySelf: "start" }}
										>
											<UserPlus size={14} />
											Νέος ασθενής
										</button>
									</div>
								)}
							</div>

							<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
								<label style={labelStyle}>
									Ημερομηνία
									<input type="date" value={qa.date} onChange={(e) => setQa((prev) => ({ ...prev, date: e.target.value }))} required style={inputStyle} />
								</label>
								<label style={labelStyle}>
									Διάρκεια
									<select value={qa.duration} onChange={(e) => setQa((prev) => ({ ...prev, duration: Number(e.target.value) }))} style={inputStyle}>
										{APPOINTMENT_DURATIONS.map((d) => (
											<option key={d} value={d}>
												{d} λεπτά
											</option>
										))}
									</select>
								</label>
							</div>

							<div style={{ display: "grid", gap: "6px" }}>
								<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
									<span style={labelStyle}>Ώρα έναρξης</span>
									<span style={{ fontSize: "11px", color: "#64748b" }}>
										<span style={{ color: "#b91c1c" }}>Κόκκινες</span> = υπάρχει ήδη ραντεβού
									</span>
								</div>
								<div style={{ display: "flex", flexWrap: "wrap", gap: "5px", maxHeight: "132px", overflowY: "auto", padding: "2px" }}>
									{qaSlots.map((slot) => {
										const active = qaMinutes === slot.minutes;
										return (
											<button
												key={slot.minutes}
												type="button"
												onClick={() => setQa((prev) => ({ ...prev, time: slot.label }))}
												aria-pressed={active}
												style={{
													padding: "5px 9px",
													borderRadius: "6px",
													fontSize: "12px",
													fontWeight: "600",
													cursor: "pointer",
													border: active ? "1px solid #0284c7" : slot.free ? "1px solid #cbd5e1" : "1px solid #fecaca",
													backgroundColor: active ? "#0284c7" : slot.free ? "#fff" : "#fef2f2",
													color: active ? "#fff" : slot.free ? "#0f172a" : "#b91c1c"
												}}
											>
												{slot.label}
											</button>
										);
									})}
								</div>
								<label style={{ ...labelStyle, gridTemplateColumns: "auto 130px", alignItems: "center", justifyContent: "start", gap: "8px", fontWeight: "500" }}>
									ή άλλη ώρα:
									<input type="time" step="300" value={qa.time} onChange={(e) => setQa((prev) => ({ ...prev, time: e.target.value }))} style={inputStyle} />
								</label>
								{qaConflicts.length > 0 && (
									<div style={warnBoxStyle}>
										Προσοχή: επικάλυψη με{" "}
										{qaConflicts
											.map((c) => {
												const s = parseMinutesFromDateTime(c.date);
												return `${toUpperClean(c.patientName)} (${formatMinutesToHHMM(s)}–${formatMinutesToHHMM(s + getApptDuration(c))})`;
											})
											.join(", ")}
										. Μπορείτε παρ' όλα αυτά να συνεχίσετε.
									</div>
								)}
							</div>

							<div style={{ display: "grid", gap: "6px" }}>
								<span style={labelStyle}>Λόγος επίσκεψης (προαιρετικό)</span>
								<div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
									{QUICK_REASONS.map((r) => (
										<button key={r} type="button" onClick={() => setQa((prev) => ({ ...prev, reason: prev.reason === r ? "" : r }))} style={chipStyle(qa.reason === r)}>
											{r}
										</button>
									))}
								</div>
								<input
									value={qa.reason}
									onChange={(e) => setQa((prev) => ({ ...prev, reason: e.target.value }))}
									placeholder="ή γράψτε άλλον λόγο..."
									style={inputStyle}
								/>
								<input
									value={qa.notes}
									onChange={(e) => setQa((prev) => ({ ...prev, notes: e.target.value }))}
									placeholder="Σημείωση (προαιρετικό)"
									style={inputStyle}
								/>
							</div>

							{modalError && <div style={errorBoxStyle}>{modalError}</div>}

							<div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
								{!qaCanSave && (
									<span style={{ fontSize: "12px", color: "#64748b", marginRight: "auto" }}>
										{!qaSelectedPatient && !(qa.newPatientMode && qa.newName.trim()) ? "Επιλέξτε ασθενή" : "Επιλέξτε ώρα"}
									</span>
								)}
								<button type="button" onClick={closeApptModal} style={secondaryButtonStyle}>
									Ακύρωση
								</button>
								<button type="submit" disabled={!qaCanSave || modalBusy} style={{ ...primaryButtonStyle, opacity: !qaCanSave || modalBusy ? 0.55 : 1, cursor: !qaCanSave || modalBusy ? "not-allowed" : "pointer" }}>
									<CalendarClock size={15} />
									{modalBusy ? "Αποθήκευση..." : "Κλείσιμο ραντεβού"}
								</button>
							</div>
						</form>
					)
				})}

			{apptDetail &&
				renderModal({
					title: "Ραντεβού",
					onClose: closeApptDetail,
					maxWidth: 520,
					children:
						detailPatient && detailVisit ? (
							<div style={{ display: "grid", gap: "14px" }}>
								<div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap" }}>
									<div>
										<strong style={{ fontSize: "16px", color: "#0f172a" }}>{toUpperClean(detailPatient.fullName)}</strong>
										<div style={{ fontSize: "13px", color: "#475569", marginTop: "2px" }}>
											{detailVisit.treatment}
											{detailVisit.tooth ? ` · Δόντι ${detailVisit.tooth}` : ""}
										</div>
										{detailVisit.notes && <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>{detailVisit.notes}</div>}
									</div>
									<span
										style={{
											fontSize: "12px",
											fontWeight: "600",
											padding: "2px 8px",
											borderRadius: "999px",
											backgroundColor: detailVisit.status === "Ολοκληρώθηκε" ? "#dcfce7" : "#e0f2fe",
											color: detailVisit.status === "Ολοκληρώθηκε" ? "#166534" : "#075985"
										}}
									>
										{detailVisit.status}
									</span>
								</div>

								{(detailPatient.mobilePhone || detailPatient.homePhone || detailPatient.phone) && (
									<a
										href={`tel:${String(detailPatient.mobilePhone || detailPatient.homePhone || detailPatient.phone).replace(/[^\d+]/g, "")}`}
										style={{ ...secondaryButtonStyle, textDecoration: "none", justifySelf: "start" }}
									>
										<Phone size={14} />
										{detailPatient.mobilePhone || detailPatient.homePhone || detailPatient.phone}
									</a>
								)}

								<div style={{ display: "grid", gap: "8px", padding: "12px", borderRadius: "8px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}>
									<span style={{ ...labelStyle, color: "#0f172a" }}>Αλλαγή ώρας</span>
									<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "8px" }}>
										<label style={labelStyle}>
											Ημερομηνία
											<input type="date" value={detailForm.date} onChange={(e) => setDetailForm((prev) => ({ ...prev, date: e.target.value }))} style={inputStyle} />
										</label>
										<label style={labelStyle}>
											Ώρα
											<input type="time" step="300" value={detailForm.time} onChange={(e) => setDetailForm((prev) => ({ ...prev, time: e.target.value }))} style={inputStyle} />
										</label>
										<label style={labelStyle}>
											Διάρκεια
											<select value={detailForm.duration} onChange={(e) => setDetailForm((prev) => ({ ...prev, duration: Number(e.target.value) }))} style={inputStyle}>
												{Array.from(new Set([...APPOINTMENT_DURATIONS, Number(detailForm.duration) || CLINIC_HOURS.stepMinutes]))
													.sort((a, b) => a - b)
													.map((d) => (
														<option key={d} value={d}>
															{d} λεπτά
														</option>
													))}
											</select>
										</label>
									</div>
									{detailConflicts.length > 0 && (
										<div style={warnBoxStyle}>
											Προσοχή: επικάλυψη με{" "}
											{detailConflicts
												.map((c) => {
													const s = parseMinutesFromDateTime(c.date);
													return `${toUpperClean(c.patientName)} (${formatMinutesToHHMM(s)}–${formatMinutesToHHMM(s + getApptDuration(c))})`;
												})
												.join(", ")}
											.
										</div>
									)}
									<button
										type="button"
										onClick={handleSaveApptDetail}
										disabled={modalBusy}
										style={{ ...primaryButtonStyle, justifySelf: "start", opacity: modalBusy ? 0.55 : 1 }}
									>
										<Save size={15} />
										{modalBusy ? "Αποθήκευση..." : "Αποθήκευση αλλαγών"}
									</button>
								</div>

								{modalError && <div style={errorBoxStyle}>{modalError}</div>}

								<div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
									{detailVisit.status !== "Ολοκληρώθηκε" && (
										<button
											type="button"
											onClick={() => handleApptStatus("Ολοκληρώθηκε")}
											disabled={modalBusy}
											style={{ ...secondaryButtonStyle, color: "#166534", backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }}
										>
											<CheckCircle2 size={14} />
											Ολοκληρώθηκε
										</button>
									)}
									<button
										type="button"
										onClick={() => {
											handleSelectPatientById(detailPatient.id);
											closeApptDetail();
											window.scrollTo({ top: 0, behavior: "smooth" });
										}}
										style={secondaryButtonStyle}
									>
										<UserCheck size={14} />
										Καρτέλα ασθενή
									</button>
									{detailBalance > 0.004 && (
										<button
											type="button"
											onClick={() => {
												closeApptDetail();
												openPayment(detailPatient.id);
											}}
											style={{ ...secondaryButtonStyle, color: "#92400e", backgroundColor: "#fffbeb", borderColor: "#fde68a" }}
										>
											<Euro size={14} />
											Είσπραξη ({detailBalance.toFixed(2)} €)
										</button>
									)}
									<button
										type="button"
										onClick={() => handleApptStatus("Ακυρώθηκε")}
										disabled={modalBusy}
										style={{ ...secondaryButtonStyle, color: "#b91c1c", backgroundColor: "#fef2f2", borderColor: "#fecaca", marginLeft: "auto" }}
									>
										<X size={14} />
										Ακύρωση ραντεβού
									</button>
								</div>
							</div>
						) : (
							<p style={{ margin: 0, fontSize: "14px", color: "#64748b" }}>Το ραντεβού δεν βρέθηκε. Ίσως έχει διαγραφεί.</p>
						)
				})}

			{paymentModal &&
				payPatient &&
				renderModal({
					title: `Είσπραξη — ${toUpperClean(payPatient.fullName)}`,
					onClose: closePaymentModal,
					maxWidth: 520,
					children: paymentModal.done ? (
						<div style={{ display: "grid", gap: "12px" }}>
							<div style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", color: "#166534" }}>
								<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "700" }}>
									<CheckCircle2 size={18} />
									Η είσπραξη καταχωρήθηκε
								</div>
								<div style={{ fontSize: "24px", fontWeight: "700", marginTop: "6px" }}>{paymentModal.done.entry.amount.toFixed(2)} €</div>
								<div style={{ fontSize: "13px" }}>
									{paymentModal.done.entry.method} · {formatDateTimeGreek(paymentModal.done.entry.date)}
								</div>
							</div>
							<div style={{ fontSize: "13px", color: "#334155" }}>
								{paymentModal.done.remainingCents > 0
									? `Εναπομείναν υπόλοιπο: ${(paymentModal.done.remainingCents / 100).toFixed(2)} €`
									: "Το υπόλοιπο του ασθενή έχει εξοφληθεί πλήρως."}
							</div>
							<div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", flexWrap: "wrap" }}>
								<button type="button" onClick={() => printPaymentReceipt(payPatient, paymentModal.done.entry)} style={secondaryButtonStyle}>
									<FileText size={14} />
									Εκτύπωση βεβαίωσης
								</button>
								<button type="button" onClick={closePaymentModal} style={primaryButtonStyle}>
									Κλείσιμο
								</button>
							</div>
						</div>
					) : (
						<form onSubmit={handleSubmitPayment} style={{ display: "grid", gap: "14px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#fffbeb", border: "1px solid #fde68a" }}>
								<span style={{ fontSize: "13px", color: "#78350f" }}>Συνολικό υπόλοιπο</span>
								<strong style={{ fontSize: "18px", color: "#b45309" }}>{(payBalanceCents / 100).toFixed(2)} €</strong>
							</div>

							<div style={{ display: "grid", gap: "6px" }}>
								<label style={labelStyle}>
									Ποσό είσπραξης (€)
									<input
										autoFocus
										type="text"
										inputMode="decimal"
										value={payForm.amount}
										onFocus={(e) => e.target.select()}
										onChange={(e) => setPayForm((prev) => ({ ...prev, amount: e.target.value }))}
										placeholder="0.00"
										style={{ ...inputStyle, fontSize: "18px", fontWeight: "700" }}
									/>
								</label>
								<div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
									<button type="button" onClick={() => setPayForm((prev) => ({ ...prev, amount: (payBalanceCents / 100).toFixed(2) }))} style={chipStyle(payAmountCents === payBalanceCents)}>
										Όλο το υπόλοιπο
									</button>
									<button type="button" onClick={() => setPayForm((prev) => ({ ...prev, amount: (Math.round(payBalanceCents / 2) / 100).toFixed(2) }))} style={chipStyle(payAmountCents === Math.round(payBalanceCents / 2) && payBalanceCents > 0 && payAmountCents !== payBalanceCents)}>
										Μισό
									</button>
								</div>
								{payForm.amount.trim() !== "" && !Number.isFinite(payAmountNum) && <div style={errorBoxStyle}>Μη έγκυρο ποσό.</div>}
								{Number.isFinite(payAmountNum) && payAmountCents > payBalanceCents && (
									<div style={errorBoxStyle}>Το ποσό υπερβαίνει το υπόλοιπο ({(payBalanceCents / 100).toFixed(2)} €).</div>
								)}
							</div>

							<div style={{ display: "grid", gap: "6px" }}>
								<span style={labelStyle}>Τρόπος πληρωμής</span>
								<div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
									{PAYMENT_METHODS.map((m) => (
										<button key={m} type="button" onClick={() => setPayForm((prev) => ({ ...prev, method: m }))} aria-pressed={payForm.method === m} style={chipStyle(payForm.method === m)}>
											{m}
										</button>
									))}
								</div>
								<input
									value={payForm.note}
									onChange={(e) => setPayForm((prev) => ({ ...prev, note: e.target.value }))}
									placeholder="Σημείωση (προαιρετικό)"
									style={inputStyle}
								/>
							</div>

							{payPreview.length > 0 && (
								<div style={{ display: "grid", gap: "4px", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "12px", color: "#334155" }}>
									<strong style={{ color: "#0f172a" }}>Θα καλύψει (πρώτα οι παλαιότερες χρεώσεις):</strong>
									{payPreview.slice(0, 5).map((a) => (
										<div key={a.visit.id} style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
											<span>
												{formatDateGreek(a.visit.date)} · {a.visit.treatment || "Ραντεβού"}
											</span>
											<span style={{ whiteSpace: "nowrap" }}>
												{(a.takeCents / 100).toFixed(2)} €{a.remainingCents > 0 ? ` (απομένει ${(a.remainingCents / 100).toFixed(2)} €)` : " ✓"}
											</span>
										</div>
									))}
									{payPreview.length > 5 && <div style={{ color: "#64748b" }}>+ {payPreview.length - 5} ακόμη χρεώσεις</div>}
								</div>
							)}

							{modalError && <div style={errorBoxStyle}>{modalError}</div>}

							<div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap" }}>
								<button type="button" onClick={closePaymentModal} style={secondaryButtonStyle}>
									Ακύρωση
								</button>
								<button
									type="submit"
									disabled={!payAmountValid || modalBusy}
									style={{ ...primaryButtonStyle, backgroundColor: "#d97706", opacity: !payAmountValid || modalBusy ? 0.55 : 1, cursor: !payAmountValid || modalBusy ? "not-allowed" : "pointer" }}
								>
									<Euro size={15} />
									{modalBusy ? "Καταχώρηση..." : `Καταχώρηση ${payAmountValid ? `${(payAmountCents / 100).toFixed(2)} €` : "είσπραξης"}`}
								</button>
							</div>
						</form>
					)
				})}

			{toast && (
				<div
					role="status"
					style={{
						position: "fixed",
						left: "50%",
						bottom: "24px",
						transform: "translateX(-50%)",
						zIndex: 1100,
						maxWidth: "90vw",
						padding: "10px 16px",
						borderRadius: "8px",
						backgroundColor: toast.type === "error" ? "#991b1b" : "#0f172a",
						color: "#fff",
						fontSize: "13px",
						fontWeight: "600",
						boxShadow: "0 8px 24px rgba(15, 23, 42, 0.3)"
					}}
				>
					{toast.message}
				</div>
			)}
		</main>
	);
}

const inputStyle = {
	width: "100%",
	boxSizing: "border-box",
	padding: "8px 10px",
	border: "1px solid #cbd5e1",
	borderRadius: "6px",
	fontSize: "14px",
	fontFamily: "inherit"
};

const labelStyle = {
	display: "grid",
	gap: "4px",
	fontSize: "12px",
	fontWeight: "600",
	color: "#334155"
};

const statBoxStyle = {
	display: "grid",
	gap: "2px",
	padding: "10px 12px",
	backgroundColor: "#f8fafc",
	border: "1px solid #e2e8f0",
	borderRadius: "8px"
};

const primaryButtonStyle = {
	display: "inline-flex",
	alignItems: "center",
	justifyContent: "center",
	gap: "6px",
	padding: "9px 14px",
	backgroundColor: "#0284c7",
	color: "#fff",
	border: "none",
	borderRadius: "6px",
	fontWeight: "600",
	fontSize: "14px",
	cursor: "pointer"
};

const secondaryButtonStyle = {
	display: "inline-flex",
	alignItems: "center",
	gap: "5px",
	padding: "7px 11px",
	backgroundColor: "#f1f5f9",
	color: "#0f172a",
	border: "1px solid #cbd5e1",
	borderRadius: "6px",
	fontSize: "12px",
	fontWeight: "600",
	cursor: "pointer"
};
