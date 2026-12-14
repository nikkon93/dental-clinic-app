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

			const mobilePhone = (row.MOBILE || "").replace(/[\r\n]+/g, " ").trim();
			const homePhone = (row.HOME_NUMBER || "").replace(/[\r\n]+/g, " ").trim();
			const phonePrimary = mobilePhone || homePhone;
			const phoneSecondary = mobilePhone && homePhone ? homePhone : "";

			const patientObj = {
				legacyCustomerId: row.CUSTOMERID || "",
				name: rawName,
				normName: norm,
				mobilePhone,
				homePhone,
				phone: phonePrimary,
				secondaryPhone: phoneSecondary,
				address: (row.ADDRES || row.ADDRESS || "").replace(/[\r\n]+/g, " ").trim(),
				notes: comments,
				visits: [],
				matchType: "patient_file",
			};

			if (patientMap.has(norm)) {
				const existing = patientMap.get(norm);
				if (!existing.mobilePhone && patientObj.mobilePhone) existing.mobilePhone = patientObj.mobilePhone;
				if (!existing.homePhone && patientObj.homePhone) existing.homePhone = patientObj.homePhone;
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
						mobilePhone: "",
						homePhone: "",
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
		const finalPatients = Array.from(patientMap.values()).map((p, index) => {
			p.visits.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
			const costSum = p.visits.reduce((acc, v) => acc + v.cost, 0);
			const paidSum = p.visits.reduce((acc, v) => acc + v.paid, 0);
			totalCostAll += costSum;
			totalPaidAll += paidSum;
			return {
				...p,
				createdAt: Date.now() - index,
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
						fullName: p.name.toLocaleUpperCase("el-GR"),
						name: p.name,
						amka: "",
						mobilePhone: p.mobilePhone || "",
						homePhone: p.homePhone || "",
						phone: p.phone || "",
						secondaryPhone: p.secondaryPhone || "",
						address: (p.address || "").toLocaleUpperCase("el-GR"),
						birthDate: "",
						allergies: "",
						medicalHistory: "",
						notes: p.notes || "",
						doctorNotes: "",
						xrayImages: [],
						legacyCustomerId: p.legacyCustomerId || "",
						visits: p.visits,
						createdAt: p.createdAt,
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
		<div
			style={{
				position: "fixed",
				inset: 0,
				zIndex: 9999,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				backgroundColor: "rgba(15, 23, 42, 0.72)",
				padding: "16px",
				fontFamily: "sans-serif"
			}}
		>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					maxHeight: "90vh",
					width: "100%",
					maxWidth: "980px",
					overflow: "hidden",
					borderRadius: "14px",
					backgroundColor: "#ffffff",
					boxShadow: "0 24px 48px rgba(15, 23, 42, 0.35)"
				}}
			>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						gap: "12px",
						borderBottom: "1px solid #e2e8f0",
						backgroundColor: "#f8fafc",
						padding: "16px 22px"
					}}
				>
					<div>
						<h2 style={{ margin: 0, fontSize: "18px", fontWeight: "700", color: "#0f172a" }}>
							Εισαγωγή Παλιάς Βάσης (Πελάτες + Εργασίες)
						</h2>
						<p style={{ margin: "4px 0 0", fontSize: "12px", color: "#64748b" }}>
							Ανέβασε τα 2 αρχεία CSV (UTF-8) για αυτόματη σύνδεση καρτελών, εργασιών και υπολοίπων.
						</p>
					</div>
					<button
						type="button"
						onClick={onClose}
						disabled={importing}
						style={{
							padding: "7px 12px",
							borderRadius: "8px",
							border: "1px solid #cbd5e1",
							backgroundColor: "#ffffff",
							color: "#334155",
							fontSize: "13px",
							fontWeight: "600",
							cursor: importing ? "not-allowed" : "pointer"
						}}
					>
						Κλείσιμο
					</button>
				</div>

				<div style={{ flex: 1, overflowY: "auto", padding: "20px 22px", display: "grid", gap: "18px" }}>
					<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" }}>
						<label
							style={{
								display: "flex",
								flexDirection: "column",
								borderRadius: "12px",
								border: "2px dashed #cbd5e1",
								padding: "14px",
								backgroundColor: "#f8fafc",
								cursor: "pointer"
							}}
						>
							<span style={{ fontSize: "14px", fontWeight: "600", color: "#0f172a" }}>1. Αρχείο Πελατών (CSV)</span>
							<span style={{ marginTop: "4px", fontSize: "12px", color: "#64748b" }}>
								Στήλες: CUSTOMERID, SURNAME_NAME, ADDRES, MOBILE, COMMENTS...
							</span>
							<input
								type="file"
								accept=".csv,text/csv"
								onChange={(e) => handleFileUpload(e, "patients")}
								style={{ marginTop: "10px", fontSize: "12px" }}
							/>
							{patientsFileName && (
								<span style={{ marginTop: "8px", fontSize: "12px", fontWeight: "600", color: "#15803d" }}>
									✓ {patientsFileName} ({patientsRows.length} γραμμές)
								</span>
							)}
						</label>

						<label
							style={{
								display: "flex",
								flexDirection: "column",
								borderRadius: "12px",
								border: "2px dashed #cbd5e1",
								padding: "14px",
								backgroundColor: "#f8fafc",
								cursor: "pointer"
							}}
						>
							<span style={{ fontSize: "14px", fontWeight: "600", color: "#0f172a" }}>2. Αρχείο Εργασιών (CSV)</span>
							<span style={{ marginTop: "4px", fontSize: "12px", color: "#64748b" }}>
								Στήλες: SURNAME_NAME, ACTION, REMARKS, TOTAL_COST, CREDIT, DATE_OF_VISIT...
							</span>
							<input
								type="file"
								accept=".csv,text/csv"
								onChange={(e) => handleFileUpload(e, "visits")}
								style={{ marginTop: "10px", fontSize: "12px" }}
							/>
							{visitsFileName && (
								<span style={{ marginTop: "8px", fontSize: "12px", fontWeight: "600", color: "#15803d" }}>
									✓ {visitsFileName} ({visitsRows.length} γραμμές)
								</span>
							)}
						</label>
					</div>

					<label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", color: "#334155", cursor: "pointer" }}>
						<input
							type="checkbox"
							checked={createMissingPatients}
							onChange={(e) => setCreateMissingPatients(e.target.checked)}
						/>
						<span>
							Δημιουργία καρτέλας αυτόματα αν κάποιος ασθενής υπάρχει μόνο στο αρχείο Εργασιών (
							<strong>{previewData.orphanNames.length}</strong> ονόματα)
						</span>
					</label>

					{(patientsRows.length > 0 || visitsRows.length > 0) && (
						<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px" }}>
							<div style={{ borderRadius: "10px", border: "1px solid #e2e8f0", backgroundColor: "#f8fafc", padding: "12px" }}>
								<div style={{ fontSize: "12px", color: "#64748b" }}>Έτοιμοι Ασθενείς</div>
								<div style={{ fontSize: "20px", fontWeight: "700", color: "#0f172a" }}>{previewData.finalPatients.length}</div>
							</div>
							<div style={{ borderRadius: "10px", border: "1px solid #e2e8f0", backgroundColor: "#f8fafc", padding: "12px" }}>
								<div style={{ fontSize: "12px", color: "#64748b" }}>Συνδεδεμένες Εργασίες</div>
								<div style={{ fontSize: "20px", fontWeight: "700", color: "#0369a1" }}>{previewData.matchedVisitsCount}</div>
							</div>
							<div style={{ borderRadius: "10px", border: "1px solid #e2e8f0", backgroundColor: "#f8fafc", padding: "12px" }}>
								<div style={{ fontSize: "12px", color: "#64748b" }}>Αυτόματα Ταιριάσματα</div>
								<div style={{ fontSize: "20px", fontWeight: "700", color: "#b45309" }}>{previewData.fuzzyMatchesLog.length}</div>
							</div>
							<div style={{ borderRadius: "10px", border: "1px solid #e2e8f0", backgroundColor: "#f8fafc", padding: "12px" }}>
								<div style={{ fontSize: "12px", color: "#64748b" }}>Συνολικό Υπόλοιπο</div>
								<div style={{ fontSize: "20px", fontWeight: "700", color: "#be123c" }}>
									{previewData.totalBalanceAll.toLocaleString("el-GR")} €
								</div>
							</div>
						</div>
					)}

					{previewData.fuzzyMatchesLog.length > 0 && (
						<div style={{ borderRadius: "10px", border: "1px solid #fde68a", backgroundColor: "#fffbeb", padding: "12px", fontSize: "12px", color: "#78350f" }}>
							<div style={{ fontWeight: "700" }}>
								Ονόματα που συνδέθηκαν αυτόματα λόγω μικροδιαφοράς ορθογραφίας:
							</div>
							<div style={{ marginTop: "6px", maxHeight: "96px", overflowY: "auto" }}>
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
							<h3 style={{ margin: "0 0 8px", fontSize: "14px", fontWeight: "600", color: "#334155" }}>
								Προεπισκόπηση Ασθενών & Ιστορικού (πρώτοι 50)
							</h3>
							<div style={{ maxHeight: "260px", overflow: "auto", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
								<table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "12px" }}>
									<thead>
										<tr style={{ backgroundColor: "#f1f5f9", color: "#334155" }}>
											<th style={{ padding: "8px 12px" }}>Ονοματεπώνυμο</th>
											<th style={{ padding: "8px 12px" }}>Τηλέφωνο</th>
											<th style={{ padding: "8px 12px" }}>Εργασίες</th>
											<th style={{ padding: "8px 12px" }}>Χρέωση</th>
											<th style={{ padding: "8px 12px" }}>Πληρωμή</th>
											<th style={{ padding: "8px 12px" }}>Υπόλοιπο</th>
										</tr>
									</thead>
									<tbody>
										{previewData.finalPatients.slice(0, 50).map((p, idx) => (
											<tr key={idx} style={{ borderTop: "1px solid #f1f5f9" }}>
												<td style={{ padding: "8px 12px", fontWeight: "600", color: "#0f172a" }}>
													{p.name}
													{p.matchType === "auto_created_from_visits" && (
														<span style={{ marginLeft: "6px", borderRadius: "4px", backgroundColor: "#fef3c7", padding: "2px 6px", fontSize: "10px", color: "#92400e" }}>
															Από εργασίες
														</span>
													)}
												</td>
												<td style={{ padding: "8px 12px", color: "#475569" }}>{p.phone || "-"}</td>
												<td style={{ padding: "8px 12px", color: "#334155" }}>{p.visits.length}</td>
												<td style={{ padding: "8px 12px", color: "#334155" }}>{p.totalCost} €</td>
												<td style={{ padding: "8px 12px", color: "#15803d" }}>{p.totalPaid} €</td>
												<td style={{ padding: "8px 12px", fontWeight: "700", color: p.balance > 0 ? "#be123c" : "#475569" }}>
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
						<div style={{ borderRadius: "8px", border: "1px solid #fecdd3", backgroundColor: "#fff1f2", padding: "10px 12px", fontSize: "12px", fontWeight: "600", color: "#be123c" }}>
							{errorMsg}
						</div>
					)}

					{progressText && (
						<div style={{ borderRadius: "8px", border: "1px solid #bae6fd", backgroundColor: "#f0f9ff", padding: "10px 12px", fontSize: "12px", fontWeight: "600", color: "#0369a1" }}>
							{progressText}
						</div>
					)}
				</div>

				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						flexWrap: "wrap",
						gap: "12px",
						borderTop: "1px solid #e2e8f0",
						backgroundColor: "#f8fafc",
						padding: "14px 22px"
					}}
				>
					<span style={{ fontSize: "12px", color: "#64748b" }}>
						Απορρίφθηκαν {previewData.skippedPatients.length} κενές/άκυρες γραμμές πελατών &{" "}
						{previewData.skippedVisits.length} εργασιών.
					</span>
					<button
						type="button"
						disabled={importing || previewData.finalPatients.length === 0}
						onClick={handleImportToFirestore}
						style={{
							borderRadius: "10px",
							border: "none",
							backgroundColor: importing || previewData.finalPatients.length === 0 ? "#94a3b8" : "#0284c7",
							padding: "10px 18px",
							fontSize: "13px",
							fontWeight: "700",
							color: "#ffffff",
							cursor: importing || previewData.finalPatients.length === 0 ? "not-allowed" : "pointer"
						}}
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
