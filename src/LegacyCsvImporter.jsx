import React, { useMemo, useState } from "react";
import { collection, doc, writeBatch } from "firebase/firestore";

const HOMOGLYPHS = {
	A: "Α", B: "Β", E: "Ε", Z: "Ζ", H: "Η", I: "Ι", K: "Κ", M: "Μ",
	N: "Ν", O: "Ο", P: "Ρ", T: "Τ", Y: "Υ", X: "Χ", S: "Σ", C: "Σ",
	U: "Υ", W: "Ω", L: "Λ", D: "Δ", G: "Γ", F: "Φ",
};

function normalizeName(raw) {
	if (!raw) return "";
	const cleaned = String(raw)
		.replace(/[\r\n]+/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.toUpperCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");

	let mapped = "";
	for (const ch of cleaned) {
		mapped += HOMOGLYPHS[ch] || ch;
	}
	return mapped.replace(/[^Α-Ω0-9 ]/g, "").replace(/\s+/g, " ").trim();
}

function levenshtein(a, b) {
	if (a === b) return 0;
	if (!a.length) return b.length;
	if (!b.length) return a.length;
	const matrix = Array.from({ length: b.length + 1 }, (_, i) => [i]);
	for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
	for (let i = 1; i <= b.length; i++) {
		for (let j = 1; j <= a.length; j++) {
			const cost = b[i - 1] === a[j - 1] ? 0 : 1;
			matrix[i][j] = Math.min(
				matrix[i - 1][j] + 1,
				matrix[i][j - 1] + 1,
				matrix[i - 1][j - 1] + cost
			);
		}
	}
	return matrix[b.length][a.length];
}

function isGarbageName(normName) {
	if (!normName || normName.length < 3) return true;
	if (/^W+$/.test(normName) || normName.startsWith("WWW")) return true;
	return false;
}

function parseCsvText(text) {
	const cleanText = text.replace(/^\uFEFF/, "");
	const firstLine = cleanText.split(/\r?\n/)[0] || "";
	const delimiter = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";

	const rows = [];
	let currentRow = [];
	let currentVal = "";
	let inQuotes = false;

	for (let i = 0; i < cleanText.length; i++) {
		const ch = cleanText[i];
		const next = cleanText[i + 1];

		if (ch === '"') {
			if (inQuotes && next === '"') {
				currentVal += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === delimiter && !inQuotes) {
			currentRow.push(currentVal);
			currentVal = "";
		} else if ((ch === "\n" || (ch === "\r" && next === "\n")) && !inQuotes) {
			if (ch === "\r") i++;
			currentRow.push(currentVal);
			if (currentRow.some((cell) => cell.trim() !== "")) {
				rows.push(currentRow);
			}
			currentRow = [];
			currentVal = "";
		} else {
			currentVal += ch;
		}
	}
	if (currentVal !== "" || currentRow.length > 0) {
		currentRow.push(currentVal);
		if (currentRow.some((cell) => cell.trim() !== "")) {
			rows.push(currentRow);
		}
	}

	if (rows.length < 2) return [];
	const headers = rows[0].map((h) => h.trim().toUpperCase());
	return rows.slice(1).map((r) => {
		const obj = {};
		headers.forEach((h, idx) => {
			obj[h] = (r[idx] || "").trim();
		});
		return obj;
	});
}

function parseGreekDate(rawDate) {
	if (!rawDate) return "";
	const clean = rawDate.trim().split(" ")[0];
	const parts = clean.split(/[\/\-\.]/);
	if (parts.length !== 3) return clean;
	let [d, m, y] = parts;
	if (y.length === 2) y = Number(y) > 50 ? `19${y}` : `20${y}`;
	return `${y.padStart(4, "0")}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

function parseAmount(raw) {
	if (!raw) return 0;
	const num = Number(String(raw).replace(/[^\d.,-]/g, "").replace(",", "."));
	return Number.isFinite(num) ? num : 0;
}

function extractToothAndNotes(remarks) {
	if (!remarks) return { tooth: "", notes: "" };
	const clean = remarks.replace(/[\r\n]+/g, " ").trim();
	const match = clean.match(/^(\d{2}(?:[,.\s/-]+\d{2})*)\s*(.*)$/);
	if (match) {
		return {
			tooth: match[1].trim(),
			notes: match[2].trim(),
		};
	}
	return { tooth: "", notes: clean };
}

export default function LegacyCsvImporter({ db, onClose, onCompleted }) {
	const [patientsRows, setPatientsRows] = useState([]);
	const [visitsRows, setVisitsRows] = useState([]);
	const [patientsFileName, setPatientsFileName] = useState("");
	const [visitsFileName, setVisitsFileName] = useState("");
	const [createMissingPatients, setCreateMissingPatients] = useState(true);
	const [importing, setImporting] = useState(false);
	const [progressText, setProgressText] = useState("");
	const [errorMsg, setErrorMsg] = useState("");

	const handleFileUpload = (e, type) => {
		const file = e.target.files?.[0];
		if (!file) return;
		setErrorMsg("");
		const reader = new FileReader();
		reader.onload = (evt) => {
			try {
				const parsed = parseCsvText(String(evt.target?.result || ""));
				if (type === "patients") {
					setPatientsRows(parsed);
					setPatientsFileName(file.name);
				} else {
					setVisitsRows(parsed);
					setVisitsFileName(file.name);
				}
			} catch (err) {
				setErrorMsg(`Σφάλμα ανάγνωσης αρχείου: ${err.message}`);
			}
		};
		reader.readAsText(file, "UTF-8");
	};

	const previewData = useMemo(() => {
		const patientMap = new Map();
		const skippedPatients = [];

		patientsRows.forEach((row, idx) => {
			const rawName = (row.SURNAME_NAME || "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
			const norm = normalizeName(rawName);
			if (isGarbageName(norm)) {
				skippedPatients.push({ line: idx + 2, rawName: rawName || "(κενό)" });
				return;
			}

			const comments = [row.COMMENTS, row.COMMENTS_XRAYS ? `Ακτινογραφίες: ${row.COMMENTS_XRAYS}` : ""]
				.filter(Boolean)
				.join("\n")
				.trim();

			const phonePrimary = (row.MOBILE || row.HOME_NUMBER || "").replace(/[\r\n]+/g, " ").trim();
			const phoneSecondary = row.MOBILE && row.HOME_NUMBER ? row.HOME_NUMBER.replace(/[\r\n]+/g, " ").trim() : "";

			const patientObj = {
				legacyCustomerId: row.CUSTOMERID || "",
				name: rawName,
				normName: norm,
				phone: phonePrimary,
				secondaryPhone: phoneSecondary,
				address: (row.ADDRES || row.ADDRESS || "").replace(/[\r\n]+/g, " ").trim(),
				notes: comments,
				visits: [],
				matchType: "patient_file",
			};

			if (patientMap.has(norm)) {
				const existing = patientMap.get(norm);
				if (!existing.phone && patientObj.phone) existing.phone = patientObj.phone;
				if (!existing.address && patientObj.address) existing.address = patientObj.address;
				if (patientObj.notes) {
					existing.notes = [existing.notes, patientObj.notes].filter(Boolean).join("\n---\n");
				}
			} else {
				patientMap.set(norm, patientObj);
			}
		});

		const allPatientsList = Array.from(patientMap.values());
		const fuzzyCache = new Map();
		const fuzzyMatchesLog = [];
		const orphanNamesSet = new Set();
		const skippedVisits = [];
		let matchedVisitsCount = 0;

		const findPatientForVisit = (normVisitName, rawVisitName) => {
			if (patientMap.has(normVisitName)) return patientMap.get(normVisitName);
			if (fuzzyCache.has(normVisitName)) return fuzzyCache.get(normVisitName);

			let bestMatch = null;
			let bestDist = Infinity;
			for (const p of allPatientsList) {
				if (Math.abs(p.normName.length - normVisitName.length) > 3) continue;
				const dist = levenshtein(p.normName, normVisitName);
				const maxAllowed = normVisitName.length >= 10 ? 2 : 1;
				if (dist <= maxAllowed && dist < bestDist) {
					bestDist = dist;
					bestMatch = p;
				}
			}

			if (bestMatch) {
				fuzzyCache.set(normVisitName, bestMatch);
				fuzzyMatchesLog.push({ from: rawVisitName, to: bestMatch.name });
				return bestMatch;
			}
			return null;
		};

		visitsRows.forEach((row, idx) => {
			const rawName = (row.SURNAME_NAME || "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
			const norm = normalizeName(rawName);
			if (isGarbageName(norm)) {
				skippedVisits.push({ line: idx + 2, rawName: rawName || "(κενό)" });
				return;
			}

			let targetPatient = findPatientForVisit(norm, rawName);

			if (!targetPatient) {
				orphanNamesSet.add(rawName);
				if (createMissingPatients) {
					targetPatient = {
						legacyCustomerId: row.CUSTOMER_ID || "",
						name: rawName,
						normName: norm,
						phone: "",
						secondaryPhone: "",
						address: "",
						notes: "Δημιουργήθηκε αυτόματα από το ιστορικό εργασιών",
						visits: [],
						matchType: "auto_created_from_visits",
					};
					patientMap.set(norm, targetPatient);
					allPatientsList.push(targetPatient);
				} else {
					return;
				}
			}

			const { tooth, notes } = extractToothAndNotes(row.REMARKS);
			const cost = parseAmount(row.TOTAL_COST);
			const paid = parseAmount(row.CREDIT);
			const action = (row.ACTION || "").replace(/[\r\n]+/g, " ").trim();

			targetPatient.visits.push({
				id: `legacy_${row.ID || row.ID1 || `${idx}_${Date.now()}`}`,
				date: parseGreekDate(row.DATE_OF_VISIT),
				treatment: action || (paid > 0 && cost === 0 ? "Έναντι λογαριασμού" : "Επίσκεψη"),
				tooth,
				notes,
				cost,
				paid,
				status: "Ολοκληρώθηκε",
			});
			matchedVisitsCount++;
		});

		let totalCostAll = 0;
		let totalPaidAll = 0;
		const finalPatients = Array.from(patientMap.values()).map((p) => {
			p.visits.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
			const costSum = p.visits.reduce((acc, v) => acc + v.cost, 0);
			const paidSum = p.visits.reduce((acc, v) => acc + v.paid, 0);
			totalCostAll += costSum;
			totalPaidAll += paidSum;
			return {
				...p,
				totalCost: costSum,
				totalPaid: paidSum,
				balance: costSum - paidSum,
			};
		});

		return {
			finalPatients,
			matchedVisitsCount,
			fuzzyMatchesLog,
			orphanNames: Array.from(orphanNamesSet),
			skippedPatients,
			skippedVisits,
			totalCostAll,
			totalPaidAll,
			totalBalanceAll: totalCostAll - totalPaidAll,
		};
	}, [patientsRows, visitsRows, createMissingPatients]);

	const handleImportToFirestore = async () => {
		if (!previewData.finalPatients.length) return;
		setImporting(true);
		setErrorMsg("");

		try {
			const patientsCol = collection(db, "patients");
			const chunkSize = 400;
			const list = previewData.finalPatients;

			for (let i = 0; i < list.length; i += chunkSize) {
				const chunk = list.slice(i, i + chunkSize);
				const batch = writeBatch(db);

				chunk.forEach((p) => {
					const newDocRef = doc(patientsCol);
					batch.set(newDocRef, {
						name: p.name,
						phone: p.phone,
						secondaryPhone: p.secondaryPhone || "",
						address: p.address,
						notes: p.notes,
						legacyCustomerId: p.legacyCustomerId || "",
						visits: p.visits,
						createdAt: new Date().toISOString(),
					});
				});

				setProgressText(`Αποθήκευση ${Math.min(i + chunkSize, list.length)} από ${list.length} ασθενείς...`);
				await batch.commit();
			}

			setProgressText("Η εισαγωγή ολοκληρώθηκε με επιτυχία!");
			if (onCompleted) onCompleted();
		} catch (err) {
			setErrorMsg(`Σφάλμα κατά την αποθήκευση στο Firestore: ${err.message}`);
		} finally {
			setImporting(false);
		}
	};

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm">
			<div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
				<div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
					<div>
						<h2 className="text-lg font-bold text-slate-800">Εισαγωγή Παλιάς Βάσης (Πελάτες + Εργασίες)</h2>
						<p className="text-xs text-slate-500">
							Ανέβασε τα 2 αρχεία CSV (UTF-8) για αυτόματη σύνδεση καρτελών, εργασιών και υπολοίπων.
						</p>
					</div>
					<button
						type="button"
						onClick={onClose}
						disabled={importing}
						className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-200"
					>
						Κλείσιμο
					</button>
				</div>

				<div className="flex-1 space-y-5 overflow-y-auto p-6">
					<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
						<label className="flex cursor-pointer flex-col rounded-xl border-2 border-dashed border-slate-300 p-4 transition hover:border-sky-500 hover:bg-sky-50/40">
							<span className="text-sm font-semibold text-slate-800">1. Αρχείο Πελατών (CSV)</span>
							<span className="mt-1 text-xs text-slate-500">
								Στήλες: CUSTOMERID, SURNAME_NAME, ADDRES, MOBILE, COMMENTS...
							</span>
							<input
								type="file"
								accept=".csv,text/csv"
								onChange={(e) => handleFileUpload(e, "patients")}
								className="mt-3 text-xs text-slate-600"
							/>
							{patientsFileName && (
								<span className="mt-2 text-xs font-medium text-emerald-700">
									✓ {patientsFileName} ({patientsRows.length} γραμμές)
								</span>
							)}
						</label>

						<label className="flex cursor-pointer flex-col rounded-xl border-2 border-dashed border-slate-300 p-4 transition hover:border-sky-500 hover:bg-sky-50/40">
							<span className="text-sm font-semibold text-slate-800">2. Αρχείο Εργασιών (CSV)</span>
							<span className="mt-1 text-xs text-slate-500">
								Στήλες: SURNAME_NAME, ACTION, REMARKS, TOTAL_COST, CREDIT, DATE_OF_VISIT...
							</span>
							<input
								type="file"
								accept=".csv,text/csv"
								onChange={(e) => handleFileUpload(e, "visits")}
								className="mt-3 text-xs text-slate-600"
							/>
							{visitsFileName && (
								<span className="mt-2 text-xs font-medium text-emerald-700">
									✓ {visitsFileName} ({visitsRows.length} γραμμές)
								</span>
							)}
						</label>
					</div>

					<label className="flex items-center gap-2 text-sm text-slate-700">
						<input
							type="checkbox"
							checked={createMissingPatients}
							onChange={(e) => setCreateMissingPatients(e.target.checked)}
							className="h-4 w-4 rounded border-slate-300 text-sky-600"
						/>
						<span>
							Δημιουργία καρτέλας αυτόματα αν κάποιος ασθενής υπάρχει μόνο στο αρχείο Εργασιών (
							<strong>{previewData.orphanNames.length}</strong> ονόματα)
						</span>
					</label>

					{(patientsRows.length > 0 || visitsRows.length > 0) && (
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
							<div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
								<div className="text-xs text-slate-500">Έτοιμοι Ασθενείς</div>
								<div className="text-xl font-bold text-slate-800">{previewData.finalPatients.length}</div>
							</div>
							<div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
								<div className="text-xs text-slate-500">Συνδεδεμένες Εργασίες</div>
								<div className="text-xl font-bold text-sky-700">{previewData.matchedVisitsCount}</div>
							</div>
							<div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
								<div className="text-xs text-slate-500">Αυτόματα Ταιριάσματα</div>
								<div className="text-xl font-bold text-amber-600">{previewData.fuzzyMatchesLog.length}</div>
							</div>
							<div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
								<div className="text-xs text-slate-500">Συνολικό Υπόλοιπο</div>
								<div className="text-xl font-bold text-rose-600">
									{previewData.totalBalanceAll.toLocaleString("el-GR")} €
								</div>
							</div>
						</div>
					)}

					{previewData.fuzzyMatchesLog.length > 0 && (
						<div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
							<div className="font-semibold">
								Ονόματα που συνδέθηκαν αυτόματα λόγω μικροδιαφοράς ορθογραφίας:
							</div>
							<div className="mt-1 max-h-24 overflow-y-auto space-y-0.5">
								{previewData.fuzzyMatchesLog.map((m, idx) => (
									<div key={idx}>
										• «{m.from}» → <strong>«{m.to}»</strong>
									</div>
								))}
							</div>
						</div>
					)}

					{previewData.finalPatients.length > 0 && (
						<div>
							<h3 className="mb-2 text-sm font-semibold text-slate-700">
								Προεπισκόπηση Ασθενών & Ιστορικού (πρώτοι 50)
							</h3>
							<div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
								<table className="w-full text-left text-xs">
									<thead className="sticky top-0 bg-slate-100 text-slate-700">
										<tr>
											<th className="px-3 py-2">Ονοματεπώνυμο</th>
											<th className="px-3 py-2">Τηλέφωνο</th>
											<th className="px-3 py-2">Εργασίες</th>
											<th className="px-3 py-2">Χρέωση</th>
											<th className="px-3 py-2">Πληρωμή</th>
											<th className="px-3 py-2">Υπόλοιπο</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-slate-100">
										{previewData.finalPatients.slice(0, 50).map((p, idx) => (
											<tr key={idx} className="hover:bg-slate-50">
												<td className="px-3 py-2 font-medium text-slate-800">
													{p.name}
													{p.matchType === "auto_created_from_visits" && (
														<span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
															Από εργασίες
														</span>
													)}
												</td>
												<td className="px-3 py-2 text-slate-600">{p.phone || "-"}</td>
												<td className="px-3 py-2 text-slate-700">{p.visits.length}</td>
												<td className="px-3 py-2 text-slate-700">{p.totalCost} €</td>
												<td className="px-3 py-2 text-emerald-700">{p.totalPaid} €</td>
												<td
													className={`px-3 py-2 font-semibold ${
														p.balance > 0 ? "text-rose-600" : "text-slate-600"
													}`}
												>
													{p.balance} €
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</div>
					)}

					{errorMsg && (
						<div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
							{errorMsg}
						</div>
					)}

					{progressText && (
						<div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs font-medium text-sky-800">
							{progressText}
						</div>
					)}
				</div>

				<div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
					<span className="text-xs text-slate-500">
						Απορρίφθηκαν {previewData.skippedPatients.length} κενές/άκυρες γραμμές πελατών &{" "}
						{previewData.skippedVisits.length} εργασιών.
					</span>
					<button
						type="button"
						disabled={importing || previewData.finalPatients.length === 0}
						onClick={handleImportToFirestore}
						className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
					>
						{importing
							? "Γίνεται εισαγωγή..."
							: `Εισαγωγή ${previewData.finalPatients.length} καρτελών στο Firestore`}
					</button>
				</div>
			</div>
		</div>
	);
}
