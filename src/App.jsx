import React, { useEffect, useState } from "react";
import { UserPlus, Search, Trash2, Stethoscope } from "lucide-react";
import {
	collection,
	addDoc,
	deleteDoc,
	doc,
	onSnapshot,
	query,
	orderBy
} from "firebase/firestore";
import { db } from "./firebase.js";

export default function App() {
	const [patients, setPatients] = useState([]);
	const [fullName, setFullName] = useState("");
	const [phone, setPhone] = useState("");
	const [notes, setNotes] = useState("");
	const [search, setSearch] = useState("");
	const [loading, setLoading] = useState(true);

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

	async function handleAddPatient(e) {
		e.preventDefault();
		if (!fullName.trim()) return;

		await addDoc(collection(db, "patients"), {
			fullName: fullName.trim(),
			phone: phone.trim(),
			notes: notes.trim(),
			createdAt: Date.now()
		});

		setFullName("");
		setPhone("");
		setNotes("");
	}

	async function handleDelete(id) {
		await deleteDoc(doc(db, "patients", id));
	}

	const filteredPatients = patients.filter(
		(p) =>
			(p.fullName || "").toLowerCase().includes(search.toLowerCase()) ||
			(p.phone || "").includes(search)
	);

	return (
		<main style={{ maxWidth: "820px", margin: "40px auto", padding: "0 16px", fontFamily: "sans-serif" }}>
			<header style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "24px" }}>
				<Stethoscope size={28} />
				<h1 style={{ margin: 0, fontSize: "24px" }}>Οδοντιατρείο — Καρτέλες Ασθενών</h1>
			</header>

			<form onSubmit={handleAddPatient} style={{ display: "grid", gap: "10px", marginBottom: "24px", padding: "16px", border: "1px solid #ddd", borderRadius: "8px" }}>
				<input
					type="text"
					placeholder="Ονοματεπώνυμο ασθενή *"
					value={fullName}
					onChange={(e) => setFullName(e.target.value)}
					required
					style={{ padding: "10px" }}
				/>
				<input
					type="text"
					placeholder="Τηλέφωνο"
					value={phone}
					onChange={(e) => setPhone(e.target.value)}
					style={{ padding: "10px" }}
				/>
				<input
					type="text"
					placeholder="Ιστορικό / Παρατηρήσεις"
					value={notes}
					onChange={(e) => setNotes(e.target.value)}
					style={{ padding: "10px" }}
				/>
				<button type="submit" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "10px 14px", cursor: "pointer" }}>
					<UserPlus size={18} />
					Προσθήκη Ασθενή
				</button>
			</form>

			<div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
				<Search size={18} />
				<input
					type="text"
					placeholder="Αναζήτηση με όνομα ή τηλέφωνο..."
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					style={{ flex: 1, padding: "10px" }}
				/>
			</div>

			{loading ? (
				<p>Φόρτωση ασθενών από τη βάση...</p>
			) : (
				<div style={{ display: "grid", gap: "10px" }}>
					{filteredPatients.map((patient) => (
						<div
							key={patient.id}
							style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", border: "1px solid #e5e5e5", borderRadius: "8px" }}
						>
							<div>
								<strong>{patient.fullName}</strong>
								{patient.phone && <div>Τηλ: {patient.phone}</div>}
								{patient.notes && <div style={{ color: "#555", fontSize: "14px" }}>{patient.notes}</div>}
							</div>
							<button
								type="button"
								onClick={() => handleDelete(patient.id)}
								title="Διαγραφή"
								style={{ padding: "8px", cursor: "pointer" }}
							>
								<Trash2 size={16} />
							</button>
						</div>
					))}
					{filteredPatients.length === 0 && <p>Δεν βρέθηκαν ασθενείς.</p>}
				</div>
			)}
		</main>
	);
}
