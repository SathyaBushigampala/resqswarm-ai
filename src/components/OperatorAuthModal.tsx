"use client";

import React, { useEffect, useState } from "react";
import { signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { Lock, LogIn, Shield, X } from "lucide-react";
import {
  getFirebaseClientAuth,
  googleAuthProvider,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";

interface OperatorAuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => Promise<void>;
}

export function OperatorAuthModal({
  open,
  onClose,
  onAuthenticated,
}: OperatorAuthModalProps) {
  const firebaseReady = isFirebaseClientConfigured();
  const [operatorName, setOperatorName] = useState("Incident Commander");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleDemoSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "demo-operator",
          operatorName: operatorName.trim() || "Incident Commander",
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Sign-in failed");
      }
      await onAuthenticated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication error");
    } finally {
      setBusy(false);
    }
  }

  async function handleFirebaseEmailSignIn(e: React.FormEvent) {
    e.preventDefault();
    const auth = getFirebaseClientAuth();
    if (!auth) return;
    setError(null);
    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const idToken = await cred.user.getIdToken();
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "firebase", idToken }),
      });
      if (!res.ok) throw new Error("Failed to establish server session");
      await onAuthenticated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Firebase sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    const auth = getFirebaseClientAuth();
    if (!auth) return;
    setError(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "firebase", idToken }),
      });
      if (!res.ok) throw new Error("Failed to verify Firebase ID token");
      await onAuthenticated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Sign-In failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="auth-modal-title"
            className="flex items-center gap-2 text-base font-bold text-slate-900"
          >
            <Shield className="h-5 w-5 text-sky-600" aria-hidden="true" />
            Operator Command Authentication
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication dialog"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {error ? (
          <div
            role="alert"
            className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {error}
          </div>
        ) : null}

        {firebaseReady ? (
          <div className="mb-5 space-y-3 border-b border-slate-200 pb-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Firebase Authentication
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign in with Google (Firebase Auth)
            </button>
            <form onSubmit={handleFirebaseEmailSignIn} className="space-y-2">
              <div>
                <label htmlFor="fb-email" className="block text-xs font-medium text-slate-700">
                  Operator Email
                </label>
                <input
                  id="fb-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="fb-pass" className="block text-xs font-medium text-slate-700">
                  Password
                </label>
                <input
                  id="fb-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Sign In with Firebase Email
              </button>
            </form>
          </div>
        ) : null}

        <form onSubmit={handleDemoSignIn} className="space-y-3">
          <div className="rounded-lg bg-sky-50 p-3 text-xs text-sky-900">
            <p className="font-semibold">Hackathon Demo Operator Session</p>
            <p className="mt-0.5 text-sky-800">
              Issues a signed HttpOnly session cookie so protected orchestration & replanning APIs can be executed cleanly during evaluation.
            </p>
          </div>

          <div>
            <label
              htmlFor="demo-op-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Operator Callsign / Name
            </label>
            <input
              id="demo-op-name"
              type="text"
              minLength={2}
              maxLength={60}
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {busy ? "Authenticating..." : "Start Authenticated Operator Session"}
          </button>
        </form>
      </div>
    </div>
  );
}
