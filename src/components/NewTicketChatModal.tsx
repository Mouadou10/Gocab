"use client";

import React, { useState, useEffect, useMemo } from "react";
import { X, Search, Users, Plus } from "lucide-react";

interface VehicleOption {
  id: string;
  plate_number: string;
  make_model: string;
  status: string;
  driver_name: string;
  driver_phone: string;
  fleet_manager_name: string;
  fleet_manager_email: string;
  in_insurance_en_cours?: boolean;
  insurance_step?: string | null;
}

interface NewTicketChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (ticketId: string, duplicateReused?: boolean, createdThread?: any) => void;
}

const TICKET_TYPES = [
  {
    key: "Vidange",
    label: "🛢️ Vidange",
    routing: "Fleet Manager + Salma",
  },
  {
    key: "AdBleu",
    label: "💧 AdBlue",
    routing: "Fleet Manager + Salma",
  },
  {
    key: "Repair",
    label: "🔧 Petite Réparation",
    routing: "Fleet Manager + Salma",
  },
  {
    key: "Accident",
    label: "💥 Accident",
    routing: "Fleet Manager + Salma",
  },
  {
    key: "VEHICLE_RECOVERY",
    label: "🚨 Récupération Chauffeur",
    routing: "Fleet Manager + Superviseur Terrain",
  },
  {
    key: "GARAGE_RECOVERY",
    label: "🏗️ Récupération Garage",
    routing: "Salma + Superviseur Terrain + Fleet Manager",
  },
];

export default function NewTicketChatModal({
  isOpen,
  onClose,
  onCreated,
}: NewTicketChatModalProps) {
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [ticketType, setTicketType] = useState("Vidange");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (vehicles.length > 0) return;
    setLoading(true);
    fetch("/api/ticket-chats/team?withVehicles=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.vehicles) setVehicles(d.vehicles);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOpen, vehicles.length]);

  const scopedVehicles = useMemo(() => {
    if (ticketType === "GARAGE_RECOVERY") {
      return vehicles.filter((v) => v.in_insurance_en_cours);
    }
    return vehicles;
  }, [vehicles, ticketType]);

  // Clear selected vehicle if switching to Récupération Garage and it is not in Assurance En Cours
  useEffect(() => {
    if (selectedVehicleId && !scopedVehicles.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId("");
    }
  }, [scopedVehicles, selectedVehicleId]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return scopedVehicles.slice(0, 50);
    return scopedVehicles
      .filter(
        (v) =>
          v.plate_number.toLowerCase().includes(q) ||
          v.driver_name.toLowerCase().includes(q) ||
          v.fleet_manager_name.toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [scopedVehicles, search]);

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) || null;
  const activeTypeObj = TICKET_TYPES.find((t) => t.key === ticketType) || TICKET_TYPES[0];

  const autoParticipantsPreview = useMemo(() => {
    const mgr = selectedVehicle?.fleet_manager_name || "Fleet Manager (Mehdi / Aziz)";
    if (ticketType === "VEHICLE_RECOVERY") {
      return `${mgr} + Superviseur Terrain`;
    }
    if (ticketType === "GARAGE_RECOVERY") {
      return `Salma Abouri + Superviseur Terrain + ${mgr}`;
    }
    return `${mgr} + Salma Abouri`;
  }, [ticketType, selectedVehicle]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) {
      setErrorMsg("Veuillez sélectionner un véhicule (immatriculation).");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ticket-chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicle_id: selectedVehicle.id,
          plate_number: selectedVehicle.plate_number,
          driver_name: selectedVehicle.driver_name,
          driver_phone: selectedVehicle.driver_phone,
          ticket_type: ticketType,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur création ticket chat");
      setNote("");
      setSelectedVehicleId("");
      setSearch("");
      onCreated(data.ticketId, data.duplicateReused, data.thread);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible de créer la discussion ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] pointer-events-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold">Nouveau Ticket Chat (par Immatriculation)</h3>
            <p className="text-[11px] text-slate-300">
              Les collègues concernés sont ajoutés automatiquement selon le type de ticket.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-3 py-2 font-medium">
              {errorMsg}
            </div>
          )}

          {/* 1. Ticket Type Selection */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">1. Type de Ticket *</label>
            <div className="grid grid-cols-2 gap-2">
              {TICKET_TYPES.map((t) => {
                const active = ticketType === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTicketType(t.key)}
                    className={`text-left p-2.5 rounded-xl border transition ${
                      active
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                        : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <div className="font-bold text-xs">{t.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? "text-indigo-100" : "text-slate-500"
                      }`}
                    >
                      {t.routing}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Vehicle Search & Picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block font-bold text-slate-700">2. Véhicule (Immatriculation) *</label>
              <span className="text-[10px] font-semibold text-slate-500">
                {ticketType === "GARAGE_RECOVERY"
                  ? `${scopedVehicles.length} véhicule(s) Assurance En Cours`
                  : `${scopedVehicles.length} véhicule(s) disponible(s)`}
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher immatriculation, chauffeur ou manager..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {loading ? (
                <div className="p-3 text-center text-slate-400">Chargement des véhicules...</div>
              ) : filteredVehicles.length === 0 ? (
                <div className="p-3 text-center text-slate-400">Aucun véhicule trouvé</div>
              ) : (
                filteredVehicles.map((v) => {
                  const sel = v.id === selectedVehicleId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVehicleId(v.id)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition ${
                        sel ? "bg-indigo-50 text-indigo-900 font-bold" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold">{v.plate_number}</span>
                        {v.driver_name && (
                          <span className="text-slate-500 font-normal ml-1.5">
                            · {v.driver_name}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                        {v.fleet_manager_name.split(" ")[0]}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Auto-Routed Participants Preview */}
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl px-3 py-2 flex items-center gap-2 text-[11px] text-indigo-900">
            <Users className="w-4 h-4 text-indigo-600 shrink-0" />
            <div>
              <span className="font-bold">Participants auto-ajoutés ({activeTypeObj.label}) :</span>{" "}
              <span>{autoParticipantsPreview}</span>
            </div>
          </div>

          {/* 3. Optional Initial Message */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              3. Message initial (optionnel)
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Ex: Voiture prête au garage Hard Auto, merci de la récupérer aujourd'hui..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedVehicle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {submitting ? "Création..." : "Créer le Ticket Chat"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
