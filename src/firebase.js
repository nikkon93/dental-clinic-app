import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
	apiKey: "AIzaSyAe1Kn8SDDyTljONXaCorfDfZqCQx6IaiI",
	authDomain: "dental-clinic-79fa0.firebaseapp.com",
	projectId: "dental-clinic-79fa0",
	storageBucket: "dental-clinic-79fa0.firebasestorage.app",
	messagingSenderId: "589903726435",
	appId: "1:589903726435:web:c167fa30fbac8b66973556"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
