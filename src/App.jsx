import React, { useEffect, useState } from "react";
import loginBgImage from "./login-bg.png";
import LegacyCsvImporter from "./LegacyCsvImporter";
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
	IdCard,
	CalendarRange,
	ChevronLeft,
	ChevronRight,
	Users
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

const BROWSER_TAB_TITLE = "Ιατρείο Χρ.Μποσμπότη";
const LOGIN_HEADER_TITLE = "Ιατρείο Χρήστου Μποσμπότη";
const MODERN_LOGIN_BG_IMAGE = `url("${loginBgImage}")`;

// Μοντέρνο favicon σε σχήμα δοντιού (data URI SVG)
const TOOTH_FAVICON_HREF = `data:image/svg+xml,${encodeURIComponent(
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
		<defs>
			<linearGradient id="toothGrad" x1="0%" y1="0%" x2="100%" y2="100%">
				<stop offset="0%" stop-color="#38bdf8"/>
				<stop offset="100%" stop-color="#0284c7"/>
			</linearGradient>
		</defs>
		<path fill="url(#toothGrad)" stroke="#0f172a" stroke-width="2.5" stroke-linejoin="round" d="M20 9c-6.5 0-11 5.2-11 12.2 0 5.5 2.4 9.5 4.2 14.3 2.1 5.6 2.8 12.9 3.7 18.8.4 2.6 2.2 3.7 4.2 3.7 2.2 0 3.7-1.6 4.4-4.8l1.6-7.6c.4-1.8 1.5-2.7 2.5-2.7s2.1.9 2.5 2.7l1.6 7.6c.7 3.2 2.2 4.8 4.4 4.8 2 0 3.8-1.1 4.2-3.7.9-5.9 1.6-13.2 3.7-18.8 1.8-4.8 4.2-8.8 4.2-14.3C55 14.2 50.5 9 44 9c-4.4 0-7.7 2.1-12 2.1S24.4 9 20 9z"/>
		<path fill="none" stroke="#ffffff" stroke-opacity="0.65" stroke-width="2.5" stroke-linecap="round" d="M17.5 15.5c-1.8 1.6-2.8 4.2-2.8 7"/>
	</svg>`
)}`;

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

function sanitizeAmka(val) {
	return String(val || "").replace(/\D/g, "").slice(0, 11);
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

function buildDailyTimeSlots(dayAppointments) {
	const startTotal = CLINIC_HOURS.startHour * 60 + CLINIC_HOURS.startMinute;
	const endTotal = CLINIC_HOURS.endHour * 60 + CLINIC_HOURS.endMinute;
	const step = CLINIC_HOURS.stepMinutes;

	const bookedMinutes = dayAppointments
		.map((a) => parseMinutesFromDateTime(a.date))
		.filter((val) => val !== null);

	const slots = [];
	for (let mins = startTotal; mins <= endTotal; mins += step) {
		const isBusy = bookedMinutes.some((bookedMin) => Math.abs(bookedMin - mins) < step);
		slots.push({
			minutes: mins,
			label: formatMinutesToHHMM(mins),
			isBusy
		});
	}
	return slots;
}

function buildVerticalDayAgendaRows(dayAppointments) {
	const startTotal = CLINIC_HOURS.startHour * 60 + CLINIC_HOURS.startMinute;
	const endTotal = CLINIC_HOURS.endHour * 60 + CLINIC_HOURS.endMinute;
	const step = CLINIC_HOURS.stepMinutes;

	const rows = [];
	for (let mins = startTotal; mins <= endTotal; mins += step) {
		const slotAppts = dayAppointments.filter((a) => {
			const bookedMin = parseMinutesFromDateTime(a.date);
			return bookedMin !== null && Math.abs(bookedMin - mins) < step;
		});
		rows.push({
			minutes: mins,
			label: formatMinutesToHHMM(mins),
			appointments: slotAppts
		});
	}

	const extraAppts = dayAppointments.filter((a) => {
		const bookedMin = parseMinutesFromDateTime(a.date);
		return bookedMin === null || bookedMin < startTotal || bookedMin > endTotal;
	});

	return { rows, extraAppts };
}

function getPatientDisplayName(patient) {
	return toUpperClean(patient?.fullName || patient?.name || "ΧΩΡΙΣ ΟΝΟΜΑ");
}

function getPatientBalance(patient) {
	const visitsList = Array.isArray(patient?.visits) ? patient.visits : [];
	return visitsList.reduce(
		(acc, v) => acc + ((Number(v.cost) || 0) - (Number(v.paid) || 0)),
		0
	);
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
		["SURNAME_NAME", "ADDRES", "ADDRESS", "MOBILE", "HOME_NUMBER", "COMMENTS", "AMKA"].includes(h)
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
	const idxAmka = hasHeader ? rawHeaders.indexOf("AMKA") : -1;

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
			const amka = idxAmka >= 0 ? sanitizeAmka(cols[idxAmka] || "") : "";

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
				amka,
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
	// Ανίχνευση μεγέθους οθόνης για βελτιστοποίηση σε κινητό
	const [isMobile, setIsMobile] = useState(() =>
		typeof window !== "undefined" ? window.innerWidth < 768 : false
	);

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
	const [showAllPatients, setShowAllPatients] = useState(false);
	const [showDebtorsSummary, setShowDebtorsSummary] = useState(false);
	const [agendaTab, setAgendaTab] = useState("today");
	const [weekAnchor, setWeekAnchor] = useState("today");

	// Προεπισκόπηση ατζέντας ημέρας (ημερομηνία σαν header, κάθετα οι ώρες)
	const [showDayPreview, setShowDayPreview] = useState(false);
	const [previewIsoDate, setPreviewIsoDate] = useState(() => getLocalTodayString());
	const [previewDateInput, setPreviewDateInput] = useState(() =>
		isoDateToDdMmYyyy(getLocalTodayString())
	);

	// Εισαγωγή CSV σε παρτίδες
	const [stagedCsvPatients, setStagedCsvPatients] = useState([]);
	const [csvFileName, setCsvFileName] = useState("");
	const [importingCsv, setImportingCsv] = useState(false);
	const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
	const [importMessage, setImportMessage] = useState("");

	// Κατάσταση φόρμας νέου ασθενή
	const [fullName, setFullName] = useState("");
	const [amka, setAmka] = useState("");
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
		amka: "",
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
	const [showLegacyImport, setShowLegacyImport] = useState(false);

	useEffect(() => {
		if (typeof document === "undefined") return;
		document.title = BROWSER_TAB_TITLE;

		let iconLink = document.querySelector("link[rel~='icon']");
		if (!iconLink) {
			iconLink = document.createElement("link");
			iconLink.rel = "icon";
			document.head.appendChild(iconLink);
		}
		iconLink.type = "image/svg+xml";
		iconLink.href = TOOTH_FAVICON_HREF;
	}, []);

	useEffect(() => {
		function handleResize() {
			setIsMobile(window.innerWidth < 768);
		}
		handleResize();
		window.addEventListener("resize", handleResize);
		return () => window.removeEventListener("resize", handleResize);
	}, []);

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
				setShowDayPreview(false);
				setShowDebtorsSummary(false);
				setShowAllPatients(false);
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
			<div
				style={{
					minHeight: "100dvh",
					width: "100%",
					boxSizing: "border-box",
					backgroundImage: MODERN_LOGIN_BG_IMAGE,
					backgroundSize: "cover",
					backgroundPosition: isMobile ? "75% center" : "center",
					backgroundRepeat: "no-repeat",
					backgroundAttachment: isMobile ? "scroll" : "fixed",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					padding: isMobile ? "16px 12px" : "32px 16px",
					fontFamily: "sans-serif"
				}}
			>
				<main style={{ width: "100%", maxWidth: "440px", color: "#1f2937" }}>
					<header
						style={{
							display: "flex",
							alignItems: "center",
							gap: "12px",
							marginBottom: "14px",
							padding: isMobile ? "12px 14px" : "14px 18px",
							borderRadius: "12px",
							backgroundColor: "rgba(15, 23, 42, 0.72)",
							backdropFilter: "blur(10px)",
							border: "1px solid rgba(255, 255, 255, 0.16)",
							color: "#f8fafc"
						}}
					>
						<div
							style={{
								width: "40px",
								height: "40px",
								borderRadius: "10px",
								backgroundColor: "rgba(56, 189, 248, 0.18)",
								border: "1px solid rgba(125, 211, 252, 0.35)",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								flexShrink: 0
							}}
						>
							<Stethoscope size={22} color="#38bdf8" />
						</div>
						<div style={{ minWidth: 0 }}>
							<div style={{ fontSize: isMobile ? "17px" : "19px", fontWeight: "700", letterSpacing: "-0.01em", lineHeight: 1.25 }}>
								{LOGIN_HEADER_TITLE}
							</div>
							<div style={{ fontSize: "12px", color: "#cbd5e1", marginTop: "2px" }}>
								Σύστημα Διαχείρισης Ασθενών & Ραντεβού
							</div>
						</div>
					</header>

					<form
						onSubmit={handleLogin}
						style={{
							display: "grid",
							gap: "13px",
							padding: isMobile ? "18px" : "24px",
							backgroundColor: "rgba(255, 255, 255, 0.95)",
							backdropFilter: "blur(12px)",
							border: "1px solid rgba(226, 232, 240, 0.9)",
							borderRadius: "14px",
							boxShadow: "0 18px 40px rgba(2, 12, 27, 0.38)"
						}}
					>
						<div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "2px" }}>
							<Lock size={20} color="#0284c7" />
							<div>
								<h1 style={{ margin: 0, fontSize: "19px", color: "#0f172a" }}>Σύνδεση</h1>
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
			</div>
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
				patientName: getPatientDisplayName(patient),
				patientPhone: patient.mobilePhone || patient.homePhone || patient.phone || "",
				patientAmka: patient.amka || "",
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

	const previewDayAppointments = allAppointments
		.filter((a) => a.datePart === previewIsoDate)
		.sort((a, b) => (a.date || "").localeCompare(b.date || ""));

	const { rows: previewVerticalRows, extraAppts: previewExtraAppts } =
		buildVerticalDayAgendaRows(previewDayAppointments);

	function handleChangePreviewIsoDate(nextIso) {
		const cleanIso = nextIso || todayStr;
		setPreviewIsoDate(cleanIso);
		setPreviewDateInput(isoDateToDdMmYyyy(cleanIso));
	}

	function handleOpenDayPreview(targetIso = todayStr) {
		handleChangePreviewIsoDate(targetIso);
		setShowDayPreview(true);
	}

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
		.map((p) => ({ ...p, balance: getPatientBalance(p) }))
		.filter((p) => p.balance > 0)
		.sort((a, b) => b.balance - a.balance);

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

		const cleanAmka = sanitizeAmka(amka);
		const cleanMobile = mobilePhone.trim();
		const cleanHome = homePhone.trim();
		const cleanAddress = toUpperClean(address).trim();

		const docRef = await addDoc(collection(db, "patients"), {
			fullName: cleanName,
			amka: cleanAmka,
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
		setAmka("");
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
			fullName: getPatientDisplayName(patient),
			amka: sanitizeAmka(patient.amka || ""),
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
			fullName: getPatientDisplayName(selectedPatient),
			amka: sanitizeAmka(selectedPatient.amka || ""),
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

		const cleanAmka = sanitizeAmka(editForm.amka);
		const cleanMobile = editForm.mobilePhone.trim();
		const cleanHome = editForm.homePhone.trim();
		const cleanAddress = toUpperClean(editForm.address).trim();

		const patientRef = doc(db, "patients", selectedPatient.id);
		await updateDoc(patientRef, {
			fullName: cleanName,
			amka: cleanAmka,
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

		const updatedVisits = existingVisits.map((v) =>
			v.id === visitId
				? {
						...v,
						status: "Ολοκληρώθηκε",
						paid: Number(v.cost) || 0
				  }
				: v
		);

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

	const trimmedSearch = search.trim().toLowerCase();
	const hasActiveFilter = Boolean(trimmedSearch) || (!isDoctorView && onlyWithBalance) || showAllPatients;

	const matchingPatients = hasActiveFilter
		? patients.filter((p) => {
				const displayName = getPatientDisplayName(p).toLowerCase();
				const matchesQuery =
					!trimmedSearch ||
					displayName.includes(trimmedSearch) ||
					(p.amka || "").includes(search.trim()) ||
					(p.mobilePhone || "").includes(search.trim()) ||
					(p.homePhone || "").includes(search.trim()) ||
					(p.phone || "").includes(search.trim()) ||
					(p.address || "").toLowerCase().includes(trimmedSearch) ||
					(p.allergies || "").toLowerCase().includes(trimmedSearch);
				const matchesBalance = !(!isDoctorView && onlyWithBalance) || getPatientBalance(p) > 0;
				return matchesQuery && matchesBalance;
		  })
		: [];

	const resultLimit = showAllPatients && !trimmedSearch && !onlyWithBalance ? 200 : 25;
	const filteredPatients = matchingPatients.slice(0, resultLimit);

	return (
		<main
			style={{
				maxWidth: "1180px",
				margin: isMobile ? "14px auto 28px" : "28px auto",
				padding: isMobile ? "0 10px" : "0 16px",
				fontFamily: "sans-serif",
				color: "#1f2937",
				overflowX: "clip"
			}}
		>
			{/* Επικεφαλίδα, Διακόπτης Γραμματεία / Ιατρός & Αποσύνδεση */}
			<header
				style={{
					display: "flex",
					flexDirection: isMobile ? "column" : "row",
					justifyContent: "space-between",
					alignItems: isMobile ? "stretch" : "center",
					flexWrap: "wrap",
					gap: "12px",
					marginBottom: isMobile ? "14px" : "20px",
					borderBottom: "1px solid #e5e7eb",
					paddingBottom: isMobile ? "12px" : "16px"
				}}
			>
				<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
					<Stethoscope size={isMobile ? 24 : 28} color="#0284c7" style={{ flexShrink: 0 }} />
					<div>
						<h1 style={{ margin: 0, fontSize: isMobile ? "19px" : "24px" }}>
							{LOGIN_HEADER_TITLE} — {isDoctorView ? "Προφίλ Ιατρού" : "Γραμματεία"}
						</h1>
						<div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px", wordBreak: "break-word" }}>
							{user.email} · {isDoctorView
								? "Κλινική καρτέλα, ιστορικό, παρατηρήσεις ιατρού, πράξεις & ακτινογραφίες"
								: "Ραντεβού, υπόλοιπα πελατών, χρεώσεις & πληρωμές"}
						</div>
					</div>
				</div>

				<div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
					<button
						type="button"
						onClick={() =>
							showDayPreview
								? setShowDayPreview(false)
								: handleOpenDayPreview(selectedVisitDatePart || todayStr)
						}
						style={{
							...secondaryButtonStyle,
							flex: isMobile ? "1 1 auto" : "0 0 auto",
							justifyContent: "center",
							backgroundColor: showDayPreview ? "#0284c7" : "#f0f9ff",
							color: showDayPreview ? "#fff" : "#0369a1",
							borderColor: "#7dd3fc"
						}}
					>
						<CalendarRange size={15} />
						{showDayPreview ? "Κλείσιμο Προεπισκόπησης" : "Προεπισκόπηση Ημέρας"}
					</button>

					<div
						role="group"
						aria-label="Επιλογή προφίλ χρήστη"
						style={{
							display: "inline-flex",
							flex: isMobile ? "1 1 100%" : "0 0 auto",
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
								flex: isMobile ? 1 : "0 0 auto",
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center",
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
								flex: isMobile ? 1 : "0 0 auto",
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center",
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

					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: isMobile ? "space-between" : "flex-start",
							flex: isMobile ? "1 1 100%" : "0 0 auto",
							gap: "8px",
							padding: "6px 10px",
							borderRadius: "10px",
							backgroundColor: totalClinicReceivables > 0 ? "#fffbeb" : "#f8fafc",
							border: totalClinicReceivables > 0 ? "1px solid #fde68a" : "1px solid #e2e8f0"
						}}
					>
						<button
							type="button"
							onClick={() => setShowDebtorsSummary((prev) => !prev)}
							title="Προβολή συγκεντρωτικής λίστας οφειλών"
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "8px",
								fontSize: "13px",
								background: "transparent",
								border: "none",
								padding: "2px 4px",
								cursor: "pointer",
								color: "inherit",
								textAlign: "left"
							}}
						>
							<Wallet size={18} color={totalClinicReceivables > 0 ? "#b45309" : "#64748b"} />
							<span style={{ color: "#64748b" }}>Σύνολο οφειλών: </span>
							<strong style={{ fontSize: "15px", color: totalClinicReceivables > 0 ? "#b45309" : "#0f172a" }}>
								{totalClinicReceivables.toFixed(2)} €
							</strong>
							<span style={{ color: "#64748b" }}>({debtors.length})</span>
						</button>

						{isMobile && (
							<button type="button" onClick={handleLogout} style={{ ...secondaryButtonStyle, padding: "6px 9px" }} title="Αποσύνδεση">
								<LogOut size={14} />
								Έξοδος
							</button>
						)}
					</div>

					{!isMobile && (
						<button type="button" onClick={handleLogout} style={secondaryButtonStyle} title="Αποσύνδεση">
							<LogOut size={14} />
							Αποσύνδεση
						</button>
					)}
				</div>
			</header>

			{/* Συγκεντρωτική Προβολή Οφειλών Πελατών */}
			{showDebtorsSummary && (
				<div
					style={{
						position: "fixed",
						inset: 0,
						zIndex: 9999,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						backgroundColor: "rgba(15, 23, 42, 0.65)",
						padding: isMobile ? "12px" : "20px"
					}}
				>
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							maxHeight: "88vh",
							width: "100%",
							maxWidth: "860px",
							overflow: "hidden",
							borderRadius: "14px",
							backgroundColor: "#ffffff",
							border: "1.5px solid #f59e0b",
							boxShadow: "0 24px 48px rgba(15, 23, 42, 0.35)"
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								flexWrap: "wrap",
								gap: "10px",
								padding: "14px 18px",
								backgroundColor: "#fffbeb",
								borderBottom: "1px solid #fde68a"
							}}
						>
							<div>
								<h2 style={{ margin: 0, fontSize: "17px", color: "#92400e", display: "flex", alignItems: "center", gap: "8px" }}>
									<Wallet size={19} />
									Συγκεντρωτική Λίστα Οφειλών ({debtors.length} πελάτες)
								</h2>
								<div style={{ fontSize: "13px", color: "#78350f", marginTop: "3px" }}>
									Συνολικό ανοιχτό υπόλοιπο ιατρείου: <strong>{totalClinicReceivables.toFixed(2)} €</strong>
								</div>
							</div>

							<button
								type="button"
								onClick={() => setShowDebtorsSummary(false)}
								style={secondaryButtonStyle}
							>
								<X size={15} />
								Κλείσιμο
							</button>
						</div>

						<div style={{ flex: 1, overflowY: "auto", padding: "16px 18px" }}>
							{debtors.length === 0 ? (
								<p style={{ margin: 0, fontSize: "14px", color: "#64748b", textAlign: "center", padding: "24px 0" }}>
									Κανένας πελάτης δεν έχει υπόλοιπο οφειλής αυτή τη στιγμή.
								</p>
							) : (
								<div style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
									<table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
										<thead>
											<tr style={{ backgroundColor: "#f8fafc", color: "#334155", borderBottom: "1px solid #e2e8f0" }}>
												<th style={{ padding: "10px 12px" }}>Ονοματεπώνυμο</th>
												<th style={{ padding: "10px 12px" }}>Τηλέφωνο</th>
												<th style={{ padding: "10px 12px" }}>Πράξεις</th>
												<th style={{ padding: "10px 12px" }}>Υπόλοιπο</th>
												<th style={{ padding: "10px 12px", textAlign: "right" }}>Ενέργεια</th>
											</tr>
										</thead>
										<tbody>
											{debtors.map((debtor) => {
												const phoneText = debtor.mobilePhone || debtor.homePhone || debtor.phone || "—";
												const visitsCount = Array.isArray(debtor.visits) ? debtor.visits.length : 0;
												return (
													<tr key={debtor.id} style={{ borderTop: "1px solid #f1f5f9" }}>
														<td style={{ padding: "10px 12px", fontWeight: "700", color: "#0f172a" }}>
															{getPatientDisplayName(debtor)}
														</td>
														<td style={{ padding: "10px 12px", color: "#475569" }}>{phoneText}</td>
														<td style={{ padding: "10px 12px", color: "#475569" }}>{visitsCount}</td>
														<td style={{ padding: "10px 12px", fontWeight: "700", color: "#b45309", whiteSpace: "nowrap" }}>
															{debtor.balance.toFixed(2)} €
														</td>
														<td style={{ padding: "10px 12px", textAlign: "right" }}>
															<button
																type="button"
																onClick={() => {
																	handleSelectPatient(debtor);
																	setShowDebtorsSummary(false);
																}}
																style={secondaryButtonStyle}
															>
																Καρτέλα
															</button>
														</td>
													</tr>
												);
											})}
										</tbody>
									</table>
								</div>
							)}
						</div>
					</div>
				</div>
			)}

			{/* Προεπισκόπηση Ατζέντας Ημέρας (Ημερομηνία σαν Header, Κάθετα οι Ώρες) */}
			{showDayPreview && (
				<section
					style={{
						marginBottom: isMobile ? "16px" : "24px",
						border: "1.5px solid #0284c7",
						borderRadius: "10px",
						backgroundColor: "#fff",
						overflow: "hidden",
						boxShadow: "0 4px 14px rgba(2, 132, 199, 0.08)"
					}}
				>
					<div
						style={{
							display: "flex",
							flexDirection: isMobile ? "column" : "row",
							justifyContent: "space-between",
							alignItems: isMobile ? "stretch" : "center",
							flexWrap: "wrap",
							gap: "10px",
							padding: isMobile ? "10px 12px" : "12px 16px",
							backgroundColor: "#0f172a",
							color: "#fff"
						}}
					>
						<div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
							<CalendarRange size={18} color="#38bdf8" />
							<div>
								<div style={{ fontSize: isMobile ? "14px" : "16px", fontWeight: "700" }}>
									{getWeekdayLabelGreek(previewIsoDate)} {formatDateGreek(previewIsoDate)}
									{previewIsoDate === todayStr ? " · ΣΗΜΕΡΑ" : ""}
								</div>
								<div style={{ fontSize: "12px", color: "#cbd5e1" }}>
									Προεπισκόπηση Ατζέντας Ημέρας · {previewDayAppointments.length} κλεισμένα ραντεβού
								</div>
							</div>
						</div>

						<div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
							<button
								type="button"
								onClick={() => handleChangePreviewIsoDate(addDaysToIsoDate(previewIsoDate, -1))}
								title="Προηγούμενη ημέρα"
								style={{ ...secondaryButtonStyle, padding: "6px 8px" }}
							>
								<ChevronLeft size={15} />
							</button>

							<input
								type="text"
								inputMode="numeric"
								placeholder="dd-mm-yyyy"
								value={previewDateInput}
								onChange={(e) => {
									const val = e.target.value;
									setPreviewDateInput(val);
									const parsed = ddMmYyyyToIsoDate(val);
									if (parsed) setPreviewIsoDate(parsed);
								}}
								onBlur={() => {
									const parsed = ddMmYyyyToIsoDate(previewDateInput);
									if (parsed) {
										setPreviewIsoDate(parsed);
										setPreviewDateInput(isoDateToDdMmYyyy(parsed));
									} else {
										setPreviewDateInput(isoDateToDdMmYyyy(previewIsoDate));
									}
								}}
								style={{ ...inputStyle, width: isMobile ? "104px" : "118px", padding: "6px 8px", fontSize: "13px", backgroundColor: "#fff", color: "#0f172a" }}
							/>

							<button
								type="button"
								onClick={() => handleChangePreviewIsoDate(addDaysToIsoDate(previewIsoDate, 1))}
								title="Επόμενη ημέρα"
								style={{ ...secondaryButtonStyle, padding: "6px 8px" }}
							>
								<ChevronRight size={15} />
							</button>

							<button
								type="button"
								onClick={() => handleChangePreviewIsoDate(todayStr)}
								style={{ ...secondaryButtonStyle, padding: "6px 10px" }}
							>
								Σήμερα
							</button>

							<button
								type="button"
								onClick={() => setShowDayPreview(false)}
								title="Κλείσιμο"
								style={{ ...secondaryButtonStyle, padding: "6px 8px" }}
							>
								<X size={15} />
							</button>
						</div>
					</div>

					<div style={{ maxHeight: isMobile ? "360px" : "440px", overflowY: "auto" }}>
						<table style={{ width: "100%", borderCollapse: "collapse", fontSize: isMobile ? "12px" : "13px" }}>
							<thead>
								<tr style={{ backgroundColor: "#f0f9ff", borderBottom: "2px solid #bae6fd" }}>
									<th style={{ width: isMobile ? "72px" : "92px", padding: isMobile ? "8px 8px" : "9px 12px", textAlign: "left", color: "#0369a1", borderRight: "1px solid #e2e8f0" }}>
										ΩΡΑ
									</th>
									<th style={{ padding: isMobile ? "8px 8px" : "9px 12px", textAlign: "left", color: "#0f172a" }}>
										{getWeekdayLabelGreek(previewIsoDate).toUpperCase()} {formatDateGreek(previewIsoDate)} — ΡΑΝΤΕΒΟΥ ΑΤΖΕΝΤΑΣ
									</th>
								</tr>
							</thead>
							<tbody>
								{previewVerticalRows.map((row) => {
									const hasAppt = row.appointments.length > 0;
									return (
										<tr
											key={row.label}
											style={{
												borderBottom: "1px solid #e2e8f0",
												backgroundColor: hasAppt ? "#fffbeb" : "#fff"
											}}
										>
											<td
												style={{
													padding: isMobile ? "7px 8px" : "8px 12px",
													fontWeight: "700",
													color: hasAppt ? "#92400e" : "#475569",
													borderRight: "1px solid #e2e8f0",
													verticalAlign: "top",
													backgroundColor: hasAppt ? "#fef3c7" : "#f8fafc"
												}}
											>
												{row.label}
											</td>
											<td style={{ padding: isMobile ? "6px 8px" : "7px 12px", verticalAlign: "top" }}>
												{!hasAppt ? (
													<button
														type="button"
														onClick={() => {
															setVisitDate(`${previewIsoDate}T${row.label}`);
															setShowDayPreview(false);
														}}
														style={{
															background: "transparent",
															border: "none",
															padding: "2px 4px",
															fontSize: "12px",
															color: "#94a3b8",
															cursor: "pointer",
															textAlign: "left"
														}}
													>
														— Ελεύθερο (κλικ για ώρα)
													</button>
												) : (
													<div style={{ display: "grid", gap: "6px" }}>
														{row.appointments.map((appt) => (
															<div
																key={`${appt.patientId}-${appt.id}`}
																style={{
																	display: "flex",
																	justifyContent: "space-between",
																	alignItems: isMobile ? "flex-start" : "center",
																	flexDirection: isMobile ? "column" : "row",
																	gap: "6px",
																	padding: "6px 9px",
																	borderRadius: "6px",
																	backgroundColor: "#fff",
																	border: "1px solid #fcd34d"
																}}
															>
																<div style={{ wordBreak: "break-word" }}>
																	<strong style={{ color: "#0f172a" }}>{toUpperClean(appt.patientName)}</strong>
																	<span style={{ color: "#334155" }}> · {appt.treatment}</span>
																	{appt.tooth && (
																		<span style={{ color: "#475569" }}> (Δόντι: {appt.tooth})</span>
																	)}
																	{appt.patientPhone && (
																		<span style={{ color: "#64748b" }}> · {appt.patientPhone}</span>
																	)}
																	{appt.notes && (
																		<div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
																			{appt.notes}
																		</div>
																	)}
																</div>
																<button
																	type="button"
																	onClick={() => {
																		handleSelectPatientById(appt.patientId);
																		setShowDayPreview(false);
																	}}
																	style={secondaryButtonStyle}
																>
																	Καρτέλα
																</button>
															</div>
														))}
													</div>
												)}
											</td>
										</tr>
									);
								})}

								{previewExtraAppts.map((appt) => (
									<tr key={`${appt.patientId}-${appt.id}`} style={{ borderBottom: "1px solid #e2e8f0", backgroundColor: "#fffbeb" }}>
										<td style={{ padding: isMobile ? "7px 8px" : "8px 12px", fontWeight: "700", color: "#92400e", borderRight: "1px solid #e2e8f0", backgroundColor: "#fef3c7" }}>
											{formatDateTimeGreek(appt.date).split(" ")[1] || "—"}
										</td>
										<td style={{ padding: isMobile ? "6px 8px" : "7px 12px" }}>
											<div style={{ display: "flex", justifyContent: "space-between", alignItems: isMobile ? "flex-start" : "center", flexDirection: isMobile ? "column" : "row", gap: "6px" }}>
												<div>
													<strong>{toUpperClean(appt.patientName)}</strong> · {appt.treatment}
													{appt.patientPhone ? ` · ${appt.patientPhone}` : ""}
												</div>
												<button
													type="button"
													onClick={() => {
														handleSelectPatientById(appt.patientId);
														setShowDayPreview(false);
													}}
													style={secondaryButtonStyle}
												>
													Καρτέλα
												</button>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</section>
			)}

			{!isDoctorView && (
				<section style={{ marginBottom: isMobile ? "16px" : "24px", padding: isMobile ? "12px" : "16px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
					<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
						<h2 style={{ margin: 0, fontSize: isMobile ? "15px" : "16px", color: "#0f172a", display: "flex", alignItems: "center", gap: "7px" }}>
							<CalendarClock size={18} color="#0284c7" />
							Πρόγραμμα Ραντεβού Ιατρείου ({formatDateGreek(todayStr)})
						</h2>

						<div style={{ display: "flex", gap: "6px", flexWrap: "wrap", width: isMobile ? "100%" : "auto" }}>
							<button
								type="button"
								onClick={() => handleOpenDayPreview(todayStr)}
								style={{
									...secondaryButtonStyle,
									backgroundColor: "#e0f2fe",
									color: "#0369a1",
									borderColor: "#7dd3fc"
								}}
							>
								<CalendarRange size={14} />
								Προεπισκόπηση Ημέρας
							</button>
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
					</div>

					{visibleAppointments.length === 0 ? (
						<p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
							{agendaTab === "today"
								? "Δεν υπάρχουν καταχωρημένα ραντεβού για σήμερα."
								: agendaTab === "upcoming"
								? "Δεν υπάρχουν επερχόμενα ραντεβού."
								: "Δεν υπάρχουν καταχωρημένα ραντεβού."}
						</p>
					) : (
						<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fill, minmax(270px, 1fr))", gap: "10px" }}>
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
										<div style={{ display: "grid", gap: "2px", minWidth: 0 }}>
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
											style={{ ...secondaryButtonStyle, flexShrink: 0 }}
										>
											Καρτέλα
										</button>
									</div>
								);
							})}
						</div>
					)}
				</section>
			)}

			<div
				style={{
					display: "grid",
					gridTemplateColumns: isMobile ? "1fr" : "minmax(300px, 370px) 1fr",
					gap: isMobile ? "16px" : "24px",
					alignItems: "start"
				}}
			>
				{/* Αριστερή Στήλη */}
				<section style={{ display: "grid", gap: isMobile ? "14px" : "18px" }}>
					<div>
						<div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px", padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: "8px", backgroundColor: "#fff" }}>
							<Search size={18} color="#64748b" />
							<input
								type="text"
								placeholder="Αναζήτηση: όνομα, ΑΜΚΑ, τηλέφωνο, περιοχή..."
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

						<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px", flexWrap: "wrap" }}>
							<div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
								{!isDoctorView && (
									<label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#334155", cursor: "pointer" }}>
										<input
											type="checkbox"
											checked={onlyWithBalance}
											onChange={(e) => setOnlyWithBalance(e.target.checked)}
										/>
										Μόνο με υπόλοιπο
									</label>
								)}

								<button
									type="button"
									onClick={() => setShowAllPatients((prev) => !prev)}
									style={{
										...secondaryButtonStyle,
										padding: "4px 9px",
										fontSize: "11px",
										backgroundColor: showAllPatients ? "#0284c7" : "#f1f5f9",
										color: showAllPatients ? "#fff" : "#0f172a",
										borderColor: showAllPatients ? "#0284c7" : "#cbd5e1"
									}}
								>
									<Users size={13} />
									{showAllPatients ? "Απόκρυψη πλήρους λίστας" : `Όλοι οι πελάτες (${patients.length})`}
								</button>
							</div>

							{hasActiveFilter && !loading && (
								<span style={{ fontSize: "11px", color: "#64748b", fontWeight: "600" }}>
									{matchingPatients.length > resultLimit
										? `${resultLimit} από ${matchingPatients.length} αποτελέσματα`
										: `${matchingPatients.length} αποτελέσματα`}
								</span>
							)}
						</div>

						{loading ? (
							<p style={{ color: "#64748b", fontSize: "13px", margin: "8px 0" }}>Φόρτωση ασθενών από τη βάση...</p>
						) : !hasActiveFilter ? (
							<p style={{ color: "#64748b", fontSize: "13px", padding: "10px 4px", margin: 0 }}>
								Γράψτε στην αναζήτηση ή πατήστε «Όλοι οι πελάτες» ({patients.length} καταχωρημένοι).
							</p>
						) : (
							<div
								style={{
									display: "grid",
									gap: "5px",
									maxHeight: isMobile ? "280px" : "360px",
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
									const displayName = getPatientDisplayName(patient);

									return (
										<div
											key={patient.id}
											onClick={() => handleSelectPatient(patient)}
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												gap: "6px",
												padding: "9px 10px",
												border: isSelected ? "1.5px solid #0284c7" : "1px solid #e2e8f0",
												backgroundColor: isSelected ? "#f0f9ff" : "#fff",
												borderRadius: "6px",
												cursor: "pointer"
											}}
										>
											<div style={{ minWidth: 0 }}>
												<div style={{ display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }}>
													<strong style={{ fontSize: "13px", color: "#0f172a" }}>{displayName}</strong>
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
												{(primaryPhone || patient.address || patient.amka) && (
													<div style={{ fontSize: "12px", color: "#475569", marginTop: "2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
														{patient.amka ? `ΑΜΚΑ: ${patient.amka}` : ""}
														{patient.amka && (primaryPhone || patient.address) ? " · " : ""}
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
													style={{ padding: "5px", background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", flexShrink: 0 }}
												>
													<Trash2 size={15} />
												</button>
											)}
										</div>
									);
								})}

								{matchingPatients.length > resultLimit && (
									<div style={{ fontSize: "11px", color: "#475569", textAlign: "center", padding: "6px 4px", backgroundColor: "#fffbeb", borderRadius: "6px", border: "1px solid #fde68a" }}>
										Εμφανίζονται {resultLimit} από {matchingPatients.length} εγγραφές. Χρησιμοποιήστε την αναζήτηση για πιο άμεσο φιλτράρισμα.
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
						<div style={{ padding: isMobile ? "12px 14px" : "14px 16px", backgroundColor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "10px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
								<h2 style={{ margin: 0, fontSize: "15px", color: "#92400e", display: "flex", alignItems: "center", gap: "6px" }}>
									<Wallet size={16} />
									Υπόλοιπα Πελατών ({debtors.length})
								</h2>
								<strong style={{ fontSize: "14px", color: "#b45309" }}>{totalClinicReceivables.toFixed(2)} €</strong>
							</div>

							{debtors.length === 0 ? (
								<p style={{ margin: 0, fontSize: "13px", color: "#78350f" }}>
									Κανένας πελάτης δεν έχει ανοιχτό υπόλοιπο αυτή τη στιγμή.
								</p>
							) : (
								<div style={{ display: "grid", gap: "6px", maxHeight: "220px", overflowY: "auto" }}>
									{debtors.map((debtor) => (
										<button
											key={debtor.id}
											type="button"
											onClick={() => handleSelectPatient(debtor)}
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												width: "100%",
												padding: "8px 10px",
												borderRadius: "7px",
												border: debtor.id === selectedId ? "1.5px solid #d97706" : "1px solid #fcd34d",
												backgroundColor: "#fff",
												cursor: "pointer",
												textAlign: "left"
											}}
										>
											<div>
												<div style={{ fontSize: "13px", fontWeight: "700", color: "#0f172a" }}>{getPatientDisplayName(debtor)}</div>
												{(debtor.mobilePhone || debtor.homePhone || debtor.phone) && (
													<div style={{ fontSize: "12px", color: "#64748b" }}>
														{debtor.mobilePhone || debtor.homePhone || debtor.phone}
													</div>
												)}
											</div>
											<span style={{ fontSize: "13px", fontWeight: "700", color: "#b45309", whiteSpace: "nowrap" }}>
												{debtor.balance.toFixed(2)} €
											</span>
										</button>
									))}
								</div>
							)}
						</div>
					)}

					{!isDoctorView && (
						<div style={{ display: "grid", gap: "10px", padding: isMobile ? "12px 14px" : "14px 16px", backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
								<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
									<Upload size={16} color="#0284c7" />
									<h2 style={{ margin: 0, fontSize: "15px", color: "#0f172a" }}>Εισαγωγή Ασθενών από CSV</h2>
								</div>
								<button
									type="button"
									onClick={() => setShowLegacyImport(true)}
									style={{ ...secondaryButtonStyle, backgroundColor: "#eef2ff", color: "#3730a3", borderColor: "#c7d2fe" }}
								>
									Εισαγωγή Παλιάς Βάσης (2 CSV)
								</button>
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
												{item.amka ? ` · ΑΜΚΑ: ${item.amka}` : ""}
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
						<form onSubmit={handleAddPatient} style={{ display: "grid", gap: "10px", padding: isMobile ? "14px" : "16px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
							<h2 style={{ margin: "0 0 4px 0", fontSize: "16px", color: "#0f172a" }}>Νέος Ασθενής</h2>
							<input
								type="text"
								placeholder="ΟΝΟΜΑΤΕΠΩΝΥΜΟ ΑΣΘΕΝΗ *"
								value={fullName}
								onChange={(e) => setFullName(toUpperClean(e.target.value))}
								required
								style={inputStyle}
							/>
							<input
								type="text"
								inputMode="numeric"
								maxLength={11}
								placeholder="ΑΜΚΑ (11 ψηφία)"
								value={amka}
								onChange={(e) => setAmka(sanitizeAmka(e.target.value))}
								style={inputStyle}
							/>
							<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: "8px" }}>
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
							<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1.4fr 1fr", gap: "8px" }}>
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
				<section style={{ padding: isMobile ? "14px" : "20px", border: "1px solid #e2e8f0", borderRadius: "10px", backgroundColor: "#fff", minHeight: isMobile ? "260px" : "420px" }}>
					{!selectedPatient ? (
						<div style={{ textAlign: "center", color: "#64748b", padding: isMobile ? "44px 12px" : "80px 16px" }}>
							<FileText size={36} style={{ marginBottom: "8px", opacity: 0.5 }} />
							<p style={{ margin: 0 }}>
								{isDoctorView
									? "Επιλέξτε έναν ασθενή από την αναζήτηση αριστερά για το ιατρικό ιστορικό, τις παρατηρήσεις ιατρού, τις πράξεις και τις ακτινογραφίες του."
									: "Επιλέξτε έναν ασθενή από την αναζήτηση αριστερά ή από τα Υπόλοιπα Πελατών για ραντεβού, χρεώσεις και πληρωμές."}
							</p>
						</div>
					) : isEditing ? (
						<form onSubmit={handleSaveEdit} style={{ display: "grid", gap: "12px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", borderBottom: "1px solid #e5e7eb", paddingBottom: "10px" }}>
								<h2 style={{ margin: 0, fontSize: isMobile ? "16px" : "18px" }}>Επεξεργασία Στοιχείων Ασθενή</h2>
								<button type="button" onClick={() => setIsEditing(false)} style={secondaryButtonStyle}>
									<X size={16} />
									Ακύρωση
								</button>
							</div>

							<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1.5fr 1fr", gap: "10px" }}>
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

								<label style={labelStyle}>
									ΑΜΚΑ
									<input
										type="text"
										inputMode="numeric"
										maxLength={11}
										placeholder="11 ψηφία"
										value={editForm.amka}
										onChange={(e) => setEditForm({ ...editForm, amka: sanitizeAmka(e.target.value) })}
										style={inputStyle}
									/>
								</label>
							</div>

							<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: "10px" }}>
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

							<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1.4fr 1fr", gap: "10px" }}>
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
						<div style={{ display: "grid", gap: isMobile ? "14px" : "20px" }}>
							<div
								style={{
									display: "flex",
									flexDirection: isMobile ? "column" : "row",
									justifyContent: "space-between",
									alignItems: isMobile ? "stretch" : "flex-start",
									gap: "10px",
									borderBottom: "1px solid #e5e7eb",
									paddingBottom: "12px"
								}}
							>
								<div>
									<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
										<h2 style={{ margin: 0, fontSize: isMobile ? "18px" : "20px", color: "#0f172a" }}>
											{getPatientDisplayName(selectedPatient)}
										</h2>
										{isMobile && (
											<button
												type="button"
												onClick={() => setSelectedId(null)}
												style={{ ...secondaryButtonStyle, padding: "5px 8px" }}
											>
												<X size={14} />
												Κλείσιμο
											</button>
										)}
									</div>
									<div style={{ display: "flex", flexWrap: "wrap", gap: isMobile ? "8px 12px" : "14px", marginTop: "6px", fontSize: isMobile ? "13px" : "14px", color: "#475569" }}>
										<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
											<IdCard size={14} /> ΑΜΚΑ: {selectedPatient.amka || "—"}
										</span>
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
								<button type="button" onClick={handleStartEdit} style={{ ...secondaryButtonStyle, justifyContent: "center" }}>
									<Edit3 size={16} />
									Επεξεργασία Στοιχείων
								</button>
							</div>

							{isDoctorView && (
								<div style={{ display: "grid", gap: "12px" }}>
									<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" }}>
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
									<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: "10px" }}>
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

									<form onSubmit={handleAddVisit} style={{ display: "grid", gap: "12px", padding: isMobile ? "12px" : "14px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px" }}>
										<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
											<h3 style={{ margin: 0, fontSize: "15px", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
												<PlusCircle size={17} color="#0284c7" />
												Νέο Ραντεβού / Θεραπεία & Χρέωση ({formatDateTimeGreek(visitDate)})
											</h3>
											<button
												type="button"
												onClick={() => handleOpenDayPreview(selectedVisitDatePart)}
												style={{ ...secondaryButtonStyle, backgroundColor: "#fff", color: "#0369a1", borderColor: "#7dd3fc" }}
											>
												<CalendarRange size={14} />
												Προεπισκόπηση {formatDateGreek(selectedVisitDatePart)}
											</button>
										</div>

										<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(170px, 1fr))", gap: "8px" }}>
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

											<div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : "repeat(auto-fit, minmax(105px, 1fr))", gap: "6px" }}>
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
																padding: isMobile ? "5px 7px" : "4px 8px",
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

										<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(140px, 1fr))", gap: "8px" }}>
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
														<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px" }}>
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

														<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(130px, 1fr))", gap: "8px" }}>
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

														<div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap" }}>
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
														flexDirection: isMobile ? "column" : "row",
														justifyContent: "space-between",
														alignItems: isMobile ? "stretch" : "center",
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
																<span style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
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

									<form onSubmit={handleAddXray} style={{ display: "grid", gap: "10px", padding: isMobile ? "12px" : "14px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", marginBottom: "12px" }}>
										<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(160px, 1fr))", gap: "8px" }}>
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
															<div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px" }}>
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

															<div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap" }}>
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
															flexDirection: isMobile ? "column" : "row",
															justifyContent: "space-between",
															alignItems: isMobile ? "stretch" : "center",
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

			{showLegacyImport && (
				<LegacyCsvImporter
					db={db}
					onClose={() => setShowLegacyImport(false)}
					onCompleted={() => {
						setShowLegacyImport(false);
					}}
				/>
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
