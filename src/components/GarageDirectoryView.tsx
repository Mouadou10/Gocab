"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  MapPin,
  Phone,
  User,
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import GarageIcon from "./icons/GarageIcon";
import { useLiveSync } from "@/context/LiveSyncContext";

export interface GarageContact {
  name: string;
  phone: string;
}

export interface ServiceGarageItem {
  id: string;
  name: string;
  service_types: string[];
  city: string;
  address: string;
  maps_url: string;
  contact_name: string;
  contact_phone: string;
  contact_phones?: string[];
  contacts?: GarageContact[];
  default_prices: Record<string, number>;
  notes: string;
  is_active: boolean;
  created_by?: string;
}

const SERVICE_OPTIONS = [
  { key: "Vidange", label: "🛢️ Vidange" },
  { key: "AdBleu", label: "💧 AdBlue" },
  { key: "Repair", label: "🔧 Petite Réparation" },
  { key: "Pneumatiques", label: "🛞 Pneumatiques" },
  { key: "Freinage", label: "🛑 Freinage & Batterie" },
  { key: "Vitres", label: "🪟 Les Vitres" },
];

export default function GarageDirectoryView() {
  const [garages, setGarages] = useState<ServiceGarageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("Casablanca");
  const [address, setAddress] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [contacts, setContacts] = useState<GarageContact[]>([{ name: "", phone: "" }]);
  const [notes, setNotes] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>(["Vidange"]);

  const fetchGarages = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/garages", { cache: "no-store" });
      if (!res.ok) throw new Error("Erreur chargement garages");
      const data = await res.json();
      setGarages(data.garages || []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible de charger l'annuaire des garages.");
    } finally {
      setLoading(false);
    }
  }, []);

  const { notifyMutation } = useLiveSync("settings", fetchGarages);

  useEffect(() => {
    fetchGarages();
  }, [fetchGarages]);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCity("Casablanca");
    setAddress("");
    setMapsUrl("");
    setContacts([{ name: "", phone: "" }]);
    setNotes("");
    setSelectedServices(["Vidange"]);
  };

  const startEdit = (g: ServiceGarageItem) => {
    setEditingId(g.id);
    setName(g.name);
    setCity(g.city || "Casablanca");
    setAddress(g.address);
    setMapsUrl(g.maps_url || "");
    if (g.contacts?.length) {
      setContacts(g.contacts.map((c) => ({ name: c.name || "", phone: c.phone || "" })));
    } else {
      const phones = g.contact_phones?.length
        ? g.contact_phones
        : (g.contact_phone || "")
            .split(/\s*\/\s*/)
            .map((p) => p.trim())
            .filter(Boolean);
      const rawNames = (g.contact_name || "")
        .split(/\s*\/\s*/)
        .map((n) => n.trim());
      const defaultName = rawNames.find(Boolean) || "";
      const paired = phones.length
        ? phones.map((phone, idx) => ({
            name: rawNames[idx] !== undefined ? rawNames[idx] || defaultName : defaultName,
            phone,
          }))
        : [{ name: defaultName, phone: "" }];
      setContacts(paired);
    }
    setNotes(g.notes || "");
    setSelectedServices(g.service_types?.length ? g.service_types : ["Vidange"]);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const updateContactAt = (idx: number, field: "name" | "phone", val: string) => {
    setContacts((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, [field]: val } : c))
    );
  };

  const addContactRow = () => {
    setContacts((prev) => [...prev, { name: "", phone: "" }]);
  };

  const removeContactAt = (idx: number) => {
    setContacts((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const toggleService = (key: string) => {
    setSelectedServices((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const cleanContacts = contacts
      .map((c) => ({ name: c.name.trim(), phone: c.phone.trim() }))
      .filter((c) => c.phone.length > 0);
    if (
      !name.trim() ||
      !address.trim() ||
      cleanContacts.length === 0 ||
      !cleanContacts[0].name
    ) {
      setErrorMsg("Veuillez renseigner le nom, l'adresse et au moins un contact (nom & téléphone).");
      return;
    }
    const primaryName = cleanContacts[0].name;
    const normalizedContacts = cleanContacts.map((c) => ({
      name: c.name || primaryName,
      phone: c.phone,
    }));

    const payload = {
      name: name.trim(),
      city: city.trim() || "Casablanca",
      address: address.trim(),
      maps_url: mapsUrl.trim(),
      contacts: normalizedContacts,
      contact_name: normalizedContacts.map((c) => c.name).join(" / "),
      contact_phone: normalizedContacts.map((c) => c.phone).join(" / "),
      contact_phones: normalizedContacts.map((c) => c.phone),
      notes: notes.trim(),
      service_types: selectedServices.length ? selectedServices : ["Vidange"],
      default_prices: {},
    };

    try {
      setSaving(true);
      const url = editingId ? `/api/garages/${editingId}` : "/api/garages";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur lors de l'enregistrement");

      setSuccessMsg(
        editingId
          ? `Garage "${payload.name}" mis à jour avec succès.`
          : `Garage "${payload.name}" ajouté à l'annuaire.`
      );
      resetForm();
      await fetchGarages();
      notifyMutation("settings");
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (g: ServiceGarageItem) => {
    try {
      const res = await fetch(`/api/garages/${g.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !g.is_active }),
      });
      if (!res.ok) throw new Error("Impossible de modifier le statut");
      await fetchGarages();
      notifyMutation("settings");
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de la mise à jour.");
    }
  };

  const handleDelete = async (g: ServiceGarageItem) => {
    if (!confirm(`Supprimer le garage "${g.name}" de l'annuaire ?`)) return;
    try {
      const res = await fetch(`/api/garages/${g.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Impossible de supprimer");
      await fetchGarages();
      notifyMutation("settings");
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de la suppression.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <GarageIcon className="w-5 h-5 text-indigo-600" />
            Annuaire Garages &amp; Prestataires (Coordination Salma)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Enregistrez ici chaque garage partenaire avec son adresse, lien Google Maps, personne à demander sur place et téléphone — sélectionnable en 1 clic dans le Ticket Messenger.
          </p>
        </div>
        <button
          onClick={fetchGarages}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Actualiser
        </button>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-xs font-medium">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Card */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm h-fit">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              {editingId ? "Modifier le Garage" : "Nouveau Garage / Station"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-500 hover:text-slate-700 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Annuler
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nom du Garage / Station *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ex: Hard Auto Services"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Services pris en charge</label>
              <div className="flex flex-wrap gap-1.5">
                {SERVICE_OPTIONS.map((opt) => {
                  const active = selectedServices.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => toggleService(opt.key)}
                      className={`px-2.5 py-1.5 rounded-lg border font-medium transition ${
                        active
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ville</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Casablanca"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block font-semibold text-slate-700">
                  Contacts sur place (Nom &amp; Téléphone) *
                </label>
                <button
                  type="button"
                  onClick={addContactRow}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold text-[11px] transition cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  Ajouter un contact
                </button>
              </div>
              <div className="space-y-2">
                {contacts.map((contact, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {idx === 0 ? "Contact principal *" : `Contact #${idx + 1}`}
                      </span>
                      {contacts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeContactAt(idx)}
                          title="Supprimer ce contact"
                          className="p-1 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      value={contact.name}
                      onChange={(e) => updateContactAt(idx, "name", e.target.value)}
                      required={idx === 0}
                      placeholder={
                        idx === 0
                          ? "Ex: M. Karim (Chef d'atelier)"
                          : "Nom du contact (ex: M. Youssef)"
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      value={contact.phone}
                      onChange={(e) => updateContactAt(idx, "phone", e.target.value)}
                      required={idx === 0}
                      placeholder={
                        idx === 0
                          ? "+212 661-..."
                          : "Numéro de téléphone (ex: +212 6...)"
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Adresse exacte *</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                placeholder="Zone Industrielle Sidi Maarouf, Casablanca"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Lien Google Maps</label>
              <input
                value={mapsUrl}
                onChange={(e) => setMapsUrl(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Notes internes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Horaires d'ouverture, remarques..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold inline-flex items-center justify-center gap-1.5 shadow-sm"
            >
              {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {saving
                ? "Enregistrement..."
                : editingId
                ? "Enregistrer les modifications"
                : "Ajouter à l'Annuaire"}
            </button>
          </form>
        </div>

        {/* Directory List */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-600">
              {garages.length} prestataire(s) enregistré(s) · {garages.filter((g) => g.is_active).length} actif(s)
            </span>
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400">
              Chargement de l'annuaire garages...
            </div>
          ) : garages.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
              Aucun garage enregistré. Ajoutez votre premier prestataire à gauche.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {garages.map((g) => (
                <div
                  key={g.id}
                  className={`bg-white border rounded-2xl p-4 shadow-sm space-y-2.5 transition ${
                    g.is_active ? "border-slate-200" : "border-slate-200 opacity-60 bg-slate-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                        {g.name}
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            g.is_active
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {g.is_active ? "Actif" : "Inactif"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">{g.city}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => startEdit(g)}
                        title="Modifier"
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleToggleActive(g)}
                        title={g.is_active ? "Désactiver" : "Activer"}
                        className="px-2 py-1 rounded-lg text-[11px] font-medium border border-slate-200 hover:bg-slate-100 text-slate-600"
                      >
                        {g.is_active ? "Pause" : "Activer"}
                      </button>
                      <button
                        onClick={() => handleDelete(g)}
                        title="Supprimer"
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {g.service_types.map((st) => (
                      <span
                        key={st}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 font-medium"
                      >
                        {st === "AdBleu"
                          ? "AdBlue"
                          : st === "Repair"
                          ? "Réparation"
                          : st === "Vitres"
                          ? "Les Vitres"
                          : st}
                      </span>
                    ))}
                  </div>

                  <div className="space-y-1 text-xs text-slate-600 pt-1">
                    <div className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{g.address}</span>
                    </div>
                    <div className="space-y-1.5 pt-0.5">
                      {(g.contacts?.length
                        ? g.contacts
                        : (() => {
                            const phones = g.contact_phones?.length
                              ? g.contact_phones
                              : (g.contact_phone || "")
                                  .split(/\s*\/\s*/)
                                  .map((p) => p.trim())
                                  .filter(Boolean);
                            const names = (g.contact_name || "")
                              .split(/\s*\/\s*/)
                              .map((n) => n.trim());
                            const fallbackName = names.find(Boolean) || "";
                            return phones.map((phone, idx) => ({
                              name: names[idx] !== undefined ? names[idx] || fallbackName : fallbackName,
                              phone,
                            }));
                          })()
                      ).map((c, idx) => (
                        <div
                          key={`${c.phone}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-medium text-slate-800 truncate">{c.name}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={`tel:${c.phone.replace(/\s+/g, "")}`}
                              className="inline-flex items-center gap-1 font-mono text-slate-700 hover:text-indigo-600 hover:underline whitespace-nowrap"
                            >
                              <Phone className="w-3 h-3 text-slate-400" />
                              {c.phone}
                            </a>
                            {idx === 0 && g.maps_url && (
                              <a
                                href={g.maps_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium shrink-0"
                              >
                                Maps <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
