import React, { useEffect, useState } from "react";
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
	Calendar,
	FileText,
	HeartPulse
} from "lucide-react";
import {
	collection,
	addDoc,
	updateDoc,
	deleteDoc,
	doc,
	onSnapshot,
	query,
	orderBy
} from "firebase/firestore";
import { db } from "./firebase.js";

export default function App() {
	const [patients, setPatients] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState("");

	// Κατάσταση φόρμας νέου ασθενή
	const [fullName, setFullName] = useState("");
	const [phone, setPhone] = useState("");
	const [birthDate, setBirthDate] = useState("");
	const [allergies, setAllergies] = useState("");
	const [medicalHistory, setMedicalHistory] = useState("");
	const [notes, setNotes] = useState("");

	// Κατάσταση επιλεγμένης καρτέλας & επεξεργασίας
	const [selectedId, setSelectedId] = useState(null);
	const [isEditing, setIsEditing] = useState(false);
	const [editForm, setEditForm] = useState({
		fullName: "",
		phone: "",
		birthDate: "",
		allergies: "",
		medicalHistory: "",
		notes: ""
	});

	useEffect(() => {
		const q = query(collection(db, "patients"), orderBy("createdAt", "desc"));
		const unsubscribe = onSnapshot(q, (snapshot) => {
			const rows = snapshot.docs.map((item) => ({
				id: item.id,
				...item.data()
			}));
			setPatients(rows);
			setLoading(false);
		});

		return () => unsubscribe();
	}, []);

	const selectedPatient = patients.find((p) => p.id === selectedId) || null;

	async function handleAddPatient(e) {
		e.preventDefault();
		if (!fullName.trim()) return;

		const docRef = await addDoc(collection(db, "patients"), {
			fullName: fullName.trim(),
			phone: phone.trim(),
			birthDate: birthDate.trim(),
			allergies: allergies.trim(),
			medicalHistory: medicalHistory.trim(),
			notes: notes.trim(),
			createdAt: Date.now()
		});

		setFullName("");
		setPhone("");
		setBirthDate("");
		setAllergies("");
		setMedicalHistory("");
		setNotes("");

		// Αυτόματη επιλογή της νέας καρτέλας
		setSelectedId(docRef.id);
		setIsEditing(false);
	}

	function handleSelectPatient(patient) {
		setSelectedId(patient.id);
		setIsEditing(false);
		setEditForm({
			fullName: patient.fullName || "",
			phone: patient.phone || "",
			birthDate: patient.birthDate || "",
			allergies: patient.allergies || "",
			medicalHistory: patient.medicalHistory || "",
			notes: patient.notes || ""
		});
	}

	function handleStartEdit() {
		if (!selectedPatient) return;
		setEditForm({
			fullName: selectedPatient.fullName || "",
			phone: selectedPatient.phone || "",
			birthDate: selectedPatient.birthDate || "",
			allergies: selectedPatient.allergies || "",
			medicalHistory: selectedPatient.medicalHistory || "",
			notes: selectedPatient.notes || ""
		});
		setIsEditing(true);
	}

	async function handleSaveEdit(e) {
		e.preventDefault();
		if (!selectedPatient || !editForm.fullName.trim()) return;

		const patientRef = doc(db, "patients", selectedPatient.id);
		await updateDoc(patientRef, {
			fullName: editForm.fullName.trim(),
			phone: editForm.phone.trim(),
			birthDate: editForm.birthDate.trim(),
			allergies: editForm.allergies.trim(),
			medicalHistory: editForm.medicalHistory.trim(),
			notes: editForm.notes.trim(),
			updatedAt: Date.now()
		});

		setIsEditing(false);
	}

	async function handleDelete(id) {
		const confirmed = window.confirm("Είστε βέβαιοι ότι θέλετε να διαγράψετε αυτή την καρτέλα ασθενή;");
		if (!confirmed) return;

		await deleteDoc(doc(db, "patients", id));
		if (selectedId === id) {
			setSelectedId(null);
			setIsEditing(false);
		}
	}

	const filteredPatients = patients.filter(
		(p) =>
			(p.fullName || "").toLowerCase().includes(search.toLowerCase()) ||
			(p.phone || "").includes(search) ||
			(p.allergies || "").toLowerCase().includes(search.toLowerCase())
	);

	return (
		<main style={{ maxWidth: "1100px", margin: "32px auto", padding: "0 16px", fontFamily: "sans-serif", color: "#1f2937" }}>
			<header style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "24px", borderBottom: "1px solid #e5e7eb", paddingBottom: "16px" }}>
				<Stethoscope size={28} color="#0284c7" />
				<h1 style={{ margin: 0, fontSize: "24px" }}>Οδοντιατρείο — Καρτέλες Ασθενών</h1>
			</header>

			<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "24px", alignItems: "start" }}>
				{/* Αριστερή Στήλη: Νέος Ασθενής & Λίστα */}
				<section style={{ display: "grid", gap: "20px" }}>
					<form onSubmit={handleAddPatient} style={{ display: "grid", gap: "10px", padding: "16px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
						<h2 style={{ margin: "0 0 4px 0", fontSize: "16px", color: "#0f172a" }}>Νέος Ασθενής</h2>
						<input
							type="text"
							placeholder="Ονοματεπώνυμο ασθενή *"
							value={fullName}
							onChange={(e) => setFullName(e.target.value)}
							required
							style={inputStyle}
						/>
						<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
							<input
								type="text"
								placeholder="Τηλέφωνο"
								value={phone}
								onChange={(e) => setPhone(e.target.value)}
								style={inputStyle}
							/>
							<input
								type="date"
								title="Ημερομηνία Γέννησης"
								value={birthDate}
								onChange={(e) => setBirthDate(e.target.value)}
								style={inputStyle}
							/>
						</div>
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
							placeholder="Οδοντιατρικές παρατηρήσεις"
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

					<div>
						<div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: "8px", backgroundColor: "#fff" }}>
							<Search size={18} color="#64748b" />
							<input
								type="text"
								placeholder="Αναζήτηση με όνομα, τηλέφωνο ή αλλεργία..."
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								style={{ flex: 1, padding: "10px 4px", border: "none", outline: "none", fontSize: "14px" }}
							/>
						</div>

						{loading ? (
							<p style={{ color: "#64748b" }}>Φόρτωση ασθενών από τη βάση...</p>
						) : (
							<div style={{ display: "grid", gap: "8px" }}>
								{filteredPatients.map((patient) => {
									const isSelected = patient.id === selectedId;
									return (
										<div
											key={patient.id}
											onClick={() => handleSelectPatient(patient)}
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												padding: "12px 14px",
												border: isSelected ? "2px solid #0284c7" : "1px solid #e2e8f0",
												backgroundColor: isSelected ? "#f0f9ff" : "#fff",
												borderRadius: "8px",
												cursor: "pointer"
											}}
										>
											<div>
												<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
													<strong>{patient.fullName}</strong>
													{patient.allergies && (
														<span title={`Αλλεργίες: ${patient.allergies}`} style={{ display: "inline-flex", alignItems: "center", color: "#dc2626" }}>
															<AlertTriangle size={15} />
														</span>
													)}
												</div>
												{patient.phone && (
													<div style={{ fontSize: "13px", color: "#475569", marginTop: "2px" }}>
														Τηλ: {patient.phone}
													</div>
												)}
											</div>
											<button
												type="button"
												onClick={(e) => {
													e.stopPropagation();
													handleDelete(patient.id);
												}}
												title="Διαγραφή καρτέλας"
												style={{ padding: "6px", background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer" }}
											>
												<Trash2 size={16} />
											</button>
										</div>
									);
								})}
								{filteredPatients.length === 0 && (
									<p style={{ color: "#64748b", textAlign: "center", padding: "16px 0" }}>
										Δεν βρέθηκαν ασθενείς.
									</p>
								)}
							</div>
						)}
					</div>
				</section>

				{/* Δεξιά Στήλη: Προβολή & Επεξεργασία Καρτέλας */}
				<section style={{ padding: "20px", border: "1px solid #e2e8f0", borderRadius: "10px", backgroundColor: "#fff", minHeight: "360px" }}>
					{!selectedPatient ? (
						<div style={{ textAlign: "center", color: "#64748b", padding: "60px 16px" }}>
							<FileText size={36} style={{ marginBottom: "8px", opacity: 0.5 }} />
							<p style={{ margin: 0 }}>Επιλέξτε έναν ασθενή από τη λίστα αριστερά για προβολή ή επεξεργασία της καρτέλας του.</p>
						</div>
					) : isEditing ? (
						<form onSubmit={handleSaveEdit} style={{ display: "grid", gap: "12px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e5e7eb", paddingBottom: "10px" }}>
								<h2 style={{ margin: 0, fontSize: "18px" }}>Επεξεργασία Καρτέλας</h2>
								<button type="button" onClick={() => setIsEditing(false)} style={secondaryButtonStyle}>
									<X size={16} />
									Ακύρωση
								</button>
							</div>

							<label style={labelStyle}>
								Ονοματεπώνυμο *
								<input
									type="text"
									value={editForm.fullName}
									onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
									required
									style={inputStyle}
								/>
							</label>

							<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
								<label style={labelStyle}>
									Τηλέφωνο
									<input
										type="text"
										value={editForm.phone}
										onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
										style={inputStyle}
									/>
								</label>
								<label style={labelStyle}>
									Ημερομηνία Γέννησης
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

							<label style={labelStyle}>
								Οδοντιατρικές Παρατηρήσεις
								<textarea
									rows={3}
									value={editForm.notes}
									onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
									style={inputStyle}
								/>
							</label>

							<button type="submit" style={primaryButtonStyle}>
								<Save size={18} />
								Αποθήκευση Αλλαγών
							</button>
						</form>
					) : (
						<div style={{ display: "grid", gap: "16px" }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #e5e7eb", paddingBottom: "12px" }}>
								<div>
									<h2 style={{ margin: 0, fontSize: "20px", color: "#0f172a" }}>{selectedPatient.fullName}</h2>
									<div style={{ display: "flex", flexWrap: "wrap", gap: "14px", marginTop: "6px", fontSize: "14px", color: "#475569" }}>
										<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
											<Phone size={14} /> {selectedPatient.phone || "Δεν έχει καταχωρηθεί"}
										</span>
										<span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
											<Calendar size={14} /> {selectedPatient.birthDate || "Χωρίς ημ. γέννησης"}
										</span>
									</div>
								</div>
								<button type="button" onClick={handleStartEdit} style={secondaryButtonStyle}>
									<Edit3 size={16} />
									Επεξεργασία
								</button>
							</div>

							{/* Πλαίσιο Αλλεργιών */}
							<div
								style={{
									padding: "12px 14px",
									borderRadius: "8px",
									backgroundColor: selectedPatient.allergies ? "#fef2f2" : "#f8fafc",
									border: selectedPatient.allergies ? "1px solid #fecaca" : "1px solid #e2e8f0"
								}}
							>
								<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", fontSize: "14px", color: selectedPatient.allergies ? "#b91c1c" : "#475569", marginBottom: "4px" }}>
									<AlertTriangle size={16} />
									Αλλεργίες
								</div>
								<div style={{ fontSize: "14px", color: selectedPatient.allergies ? "#7f1d1d" : "#64748b" }}>
									{selectedPatient.allergies || "Καμία γνωστή αλλεργία καταχωρημένη."}
								</div>
							</div>

							{/* Ιατρικό Ιστορικό */}
							<div style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}>
								<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", fontSize: "14px", color: "#0f172a", marginBottom: "4px" }}>
									<HeartPulse size={16} color="#0284c7" />
									Ιατρικό Ιστορικό & Φαρμακευτική Αγωγή
								</div>
								<div style={{ fontSize: "14px", color: "#334155", whiteSpace: "pre-wrap" }}>
									{selectedPatient.medicalHistory || "Δεν υπάρχουν καταχωρημένα στοιχεία ιατρικού ιστορικού."}
								</div>
							</div>

							{/* Οδοντιατρικές Παρατηρήσεις */}
							<div style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}>
								<div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "bold", fontSize: "14px", color: "#0f172a", marginBottom: "4px" }}>
									<FileText size={16} color="#0284c7" />
									Οδοντιατρικές Παρατηρήσεις
								</div>
								<div style={{ fontSize: "14px", color: "#334155", whiteSpace: "pre-wrap" }}>
									{selectedPatient.notes || "Δεν υπάρχουν παρατηρήσεις."}
								</div>
							</div>
						</div>
					)}
				</section>
			</div>
		</main>
	);
}

const inputStyle = {
	width: "100%",
	boxSizing: "border-box",
	padding: "9px 10px",
	border: "1px solid #cbd5e1",
	borderRadius: "6px",
	fontSize: "14px",
	fontFamily: "inherit"
};

const labelStyle = {
	display: "grid",
	gap: "4px",
	fontSize: "13px",
	fontWeight: "600",
	color: "#334155"
};

const primaryButtonStyle = {
	display: "inline-flex",
	alignItems: "center",
	justifyContent: "center",
	gap: "6px",
	padding: "10px 14px",
	backgroundColor: "#0284c7",
	color: "#fff",
	border: "none",
	borderRadius: "6px",
	fontWeight: "600",
	cursor: "pointer"
};

const secondaryButtonStyle = {
	display: "inline-flex",
	alignItems: "center",
	gap: "6px",
	padding: "7px 12px",
	backgroundColor: "#f1f5f9",
	color: "#0f172a",
	border: "1px solid #cbd5e1",
	borderRadius: "6px",
	fontSize: "13px",
	fontWeight: "600",
	cursor: "pointer"
};
