"use client";

/**
 * KanbanColumn Component
 *
 * A single column in the Kanban board. Acts as a drop zone for
 * @dnd-kit and renders a list of LeadCards.
 */

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { Inbox } from "lucide-react";
import LeadCard from "./LeadCard";
import { useLanguage } from "@/context/LanguageContext";
import type { ZoneFilterValue } from "@/lib/morocco-zones";

interface Lead {
  id: string;
  raw_name: string;
  sanitized_phone: string;
  board_column: string;
  brand_status: string | null;
  training_status: string | null;
  reminder_date: string | null;
  preorder_amount: number | null;
  city: string | null;
  has_cin: boolean;
  has_fiche_anthropometrique: boolean;
  has_confirmation_adresse: boolean;
  has_permis: boolean;
  campaign_source: string;
  created_at: string;
  presence_confirmed?: boolean;
  presence_confirmed_at?: string | null;
  whatsapp_invite_sent?: boolean;
  whatsapp_invite_sent_at?: string | null;
  referrer_name?: string | null;
  referrer_phone?: string | null;
  notes?: string | null;
}

/** Maps DB enum & statuses to user-friendly column titles. */
const COLUMN_LABELS: Record<string, string> = {
  // Leads Page
  NEW_LEADS: "New Leads",
  "Not interested": "Not Interested",
  "No response 1": "No Response 1",
  "Training fixed": "Training Fixed",
  "To Recall": "To Recall",
  "Wrong number": "Wrong Number",
  "No response 2": "No Response 2",
  "Hors zone": "Hors Zone",
  "Already a client": "Already a Client",

  // Training Page
  Scheduled: "Training Fixed (Scheduled)",
  Attended: "Attended",
  "Attended and not interested": "Attended & Not Interested",
  Pending: "Pending",
  "Refused the offer": "Refused Offer",
  "Assign vehicle": "Assign Vehicle",
  "Accept offer": "Assign Vehicle",
  "Not attended": "Not Attended",
  "No response": "No Response",
  Preorder: "Preorder",
  VEHICLE_ASSIGNMENT: "Assign Vehicle",
};

const COLUMN_LABELS_BY_LANG: Record<string, Record<string, string>> = {
  ru: {
    NEW_LEADS: "Новые лиды",
    "Not interested": "Не заинтересован",
    "No response 1": "Нет ответа 1",
    "Training fixed": "Обучение назначено",
    "To Recall": "Перезвонить",
    "Wrong number": "Неверный номер",
    "No response 2": "Нет ответа 2",
    "Hors zone": "Вне зоны",
    "Already a client": "Уже клиент",
    Scheduled: "Обучение назначено (План)",
    Attended: "Присутствовал",
    "Attended and not interested": "Был, не заинтересован",
    Pending: "В ожидании",
    "Refused the offer": "Отказ от предложения",
    "Assign vehicle": "Выдача авто",
    "Accept offer": "Выдача авто",
    "Not attended": "Не пришел",
    "No response": "Нет ответа",
    Preorder: "Предзаказ",
    VEHICLE_ASSIGNMENT: "Выдача авто",
  },
  fr: {
    NEW_LEADS: "Nouvelles demandes",
    "Not interested": "Pas intéressé",
    "No response 1": "Pas de réponse 1",
    "Training fixed": "Formation fixée",
    "To Recall": "À rappeler",
    "Wrong number": "Faux numéro",
    "No response 2": "Pas de réponse 2",
    "Hors zone": "Hors zone",
    "Already a client": "Déjà client",
    Scheduled: "Formation fixée (Planifié)",
    Attended: "Présent",
    "Attended and not interested": "Présent & Non intéressé",
    Pending: "En attente",
    "Refused the offer": "Offre refusée",
    "Assign vehicle": "Attribution véhicule",
    "Accept offer": "Attribution véhicule",
    "Not attended": "Non présenté",
    "No response": "Pas de réponse",
    Preorder: "Précommande",
    VEHICLE_ASSIGNMENT: "Attribution véhicule",
  },
  ar: {
    NEW_LEADS: "طلبات جديدة",
    "Not interested": "غير مهتم",
    "No response 1": "لا يجيب 1",
    "Training fixed": "تم تحديد التدريب",
    "To Recall": "إعادة الاتصال",
    "Wrong number": "رقم خاطئ",
    "No response 2": "لا يجيب 2",
    "Hors zone": "خارج النطاق",
    "Already a client": "عميل سابق",
    Scheduled: "تدريب محدد (مجدول)",
    Attended: "حاضر",
    "Attended and not interested": "حضر وغير مهتم",
    Pending: "قيد الانتظار",
    "Refused the offer": "رفض العرض",
    "Assign vehicle": "تسليم السيارة",
    "Accept offer": "تسليم السيارة",
    "Not attended": "لم يحضر",
    "No response": "لا يجيب",
    Preorder: "طلب مسبق",
    VEHICLE_ASSIGNMENT: "تسليم السيارة",
  },
};

/** Column-specific accent colors (left border gradient). */
const COLUMN_ACCENTS: Record<string, string> = {
  NEW_LEADS: "from-blue-500 to-blue-600",
  "Training fixed": "from-teal-500 to-emerald-500",
  "Already a client": "from-olive to-green-600",
  "Hors zone": "from-purple-500 to-indigo-500",
  Scheduled: "from-indigo-500 to-purple-500",
  "Assign vehicle": "from-emerald-500 to-teal-600",
  "Accept offer": "from-emerald-500 to-teal-600",
  VEHICLE_ASSIGNMENT: "from-emerald-500 to-teal-600",
  Pending: "from-amber-500 to-orange-500",
  Preorder: "from-pink-500 to-rose-500",
};

interface KanbanColumnProps {
  columnId: string;
  leads: Lead[];
  onCardClick: (lead: Lead) => void;
  onLeadUpdate?: (lead: Lead) => void;
  isDailyGoalAchieved?: boolean;
  totalNewLeadsCount?: number;
  dailyTrainingFixedToday?: number;
  dailyTrainingTarget?: number;
  callsDoneToday?: number;
  dailyCallsTarget?: number;
  trainingDateFilter?: string;
  onTrainingDateFilterChange?: (date: string) => void;
  availableTrainingDates?: { date: string; label: string; count: number }[];
  totalTrainingFixedCount?: number;
  selectedLeadIds?: string[];
  onToggleSelectLead?: (leadId: string) => void;
  onToggleSelectColumn?: (columnLeadIds: string[]) => void;
  newLeadsZoneFilter?: ZoneFilterValue;
  onNewLeadsZoneFilterChange?: (zone: ZoneFilterValue) => void;
  newLeadsZoneCounts?: Record<ZoneFilterValue, number>;
}

function KanbanColumnComponent({
  columnId,
  leads = [],
  onCardClick,
  onLeadUpdate,
  isDailyGoalAchieved,
  totalNewLeadsCount,
  dailyTrainingFixedToday,
  dailyTrainingTarget,
  callsDoneToday,
  dailyCallsTarget,
  trainingDateFilter,
  onTrainingDateFilterChange,
  availableTrainingDates,
  totalTrainingFixedCount,
  selectedLeadIds = [],
  onToggleSelectLead,
  onToggleSelectColumn,
  newLeadsZoneFilter,
  onNewLeadsZoneFilterChange,
  newLeadsZoneCounts,
}: KanbanColumnProps) {
  const safeLeads = Array.isArray(leads) ? leads : [];
  const selectedSet = useMemo(() => new Set(selectedLeadIds), [selectedLeadIds]);
  const columnLeadIds = useMemo(() => safeLeads.map((l) => l.id), [safeLeads]);
  const allColumnSelected =
    columnLeadIds.length > 0 && columnLeadIds.every((id) => selectedSet.has(id));
  const someColumnSelected = columnLeadIds.some((id) => selectedSet.has(id));

  // Windowed progressive rendering so columns with 3,000+ leads stay instant (<35ms mount)
  const INITIAL_VISIBLE_CARDS = 60;
  const LOAD_MORE_STEP = 60;
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_CARDS);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_CARDS);
  }, [columnId, trainingDateFilter]);

  const visibleLeads = useMemo(
    () =>
      safeLeads.length > visibleCount
        ? safeLeads.slice(0, visibleCount)
        : safeLeads,
    [safeLeads, visibleCount]
  );

  const visibleLeadIds = useMemo(
    () => visibleLeads.map((l) => l.id),
    [visibleLeads]
  );

  const hasMoreCards = safeLeads.length > visibleLeads.length;

  const handleColumnScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (!hasMoreCards) return;
      const el = e.currentTarget;
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 300) {
        setVisibleCount((prev) => Math.min(safeLeads.length, prev + LOAD_MORE_STEP));
      }
    },
    [hasMoreCards, safeLeads.length]
  );

  const { setNodeRef, isOver, attributes, listeners, transform, transition } = useSortable({
    id: columnId,
    data: { type: "Column", columnId },
  });

  const style = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    transition,
  };

  const { language } = useLanguage();
  const columnTitle = (COLUMN_LABELS_BY_LANG[language] && COLUMN_LABELS_BY_LANG[language][columnId])
    || (COLUMN_LABELS[columnId] || columnId);

  const isNewLeadsColumn = columnId === "NEW_LEADS";
  const [isGoalBannerExpanded, setIsGoalBannerExpanded] = useState(false);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`
        flex flex-col glass-panel rounded-3xl min-h-[calc(100vh-14rem)] w-80 min-w-[20rem] flex-shrink-0
        transition-all duration-300
        ${isOver ? "ring-2 ring-navy/40 bg-navy/5 scale-[1.01]" : ""}
      `}
    >
      {/* Column Header */}
      <div 
        className="flex items-center gap-2 px-3.5 py-3.5 rounded-t-3xl bg-white/70 backdrop-blur-sm border-b border-slate-100 cursor-grab active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        {/* Column Select All Checkbox */}
        {safeLeads.length > 0 && onToggleSelectColumn && (
          <label
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="flex items-center cursor-pointer p-0.5 rounded hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors"
            title={
              allColumnSelected
                ? "Désélectionner toute la colonne"
                : `Sélectionner tous les leads (${safeLeads.length})`
            }
          >
            <input
              type="checkbox"
              checked={allColumnSelected}
              ref={(el) => {
                if (el) el.indeterminate = someColumnSelected && !allColumnSelected;
              }}
              onChange={() => onToggleSelectColumn(columnLeadIds)}
              className="w-3.5 h-3.5 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
            />
          </label>
        )}

        {/* Accent dot */}
        <div
          className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${
            COLUMN_ACCENTS[columnId] || "from-gray-400 to-gray-500"
          }`}
        />
        <h3 className="text-xs font-black text-slate-800 tracking-wide uppercase truncate">
          {columnTitle}
        </h3>
        <span
          className={`ml-auto text-3xs font-extrabold px-2 py-0.5 rounded-full font-mono shadow-3xs shrink-0 ${
            isNewLeadsColumn && isDailyGoalAchieved
              ? "bg-emerald-100 text-emerald-800 font-black border border-emerald-200"
              : isNewLeadsColumn
              ? "bg-blue-100 text-blue-800 border border-blue-200"
              : "bg-slate-100 text-slate-600 border border-slate-200"
          }`}
        >
          {isNewLeadsColumn && isDailyGoalAchieved
            ? (language === "ru" ? "✅ Достигнуто" : language === "ar" ? "✅ محقق" : "✅ Atteint")
            : isNewLeadsColumn && totalNewLeadsCount !== undefined
            ? `${safeLeads.length} / ${totalNewLeadsCount}`
            : safeLeads.length}
        </span>
      </div>

      {/* Interactive City / Zone Filter Strip for NEW_LEADS (Casa–Rabat Corridor) */}
      {isNewLeadsColumn && onNewLeadsZoneFilterChange && newLeadsZoneFilter && (
        <div
          className="px-3 py-2 bg-blue-50/70 border-b border-blue-100/80 flex flex-col gap-1.5 cursor-default"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNewLeadsZoneFilterChange("CASA_RABAT_ZONE")}
              className={`flex-1 px-2 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer truncate ${
                newLeadsZoneFilter === "CASA_RABAT_ZONE"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white text-blue-800 border border-blue-200 hover:bg-blue-100"
              }`}
              title="Afficher uniquement Casablanca, Rabat et les villes autour"
            >
              📍 Casa–Rabat ({newLeadsZoneCounts?.CASA_RABAT_ZONE ?? safeLeads.length})
            </button>
            <button
              type="button"
              onClick={() => onNewLeadsZoneFilterChange("ALL")}
              className={`px-2 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer shrink-0 ${
                newLeadsZoneFilter === "ALL"
                  ? "bg-slate-700 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
              title="Afficher toutes les villes"
            >
              Toutes ({newLeadsZoneCounts?.ALL ?? totalNewLeadsCount ?? safeLeads.length})
            </button>
          </div>
          <select
            value={newLeadsZoneFilter}
            onChange={(e) => onNewLeadsZoneFilterChange(e.target.value as ZoneFilterValue)}
            className="w-full text-[11px] font-semibold text-slate-700 bg-white border border-blue-200/90 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-400/40 cursor-pointer"
            aria-label="Filtrer les nouvelles demandes par zone"
          >
            <option value="CASA_RABAT_ZONE">
              📍 Toute la zone Casa–Rabat &amp; environs ({newLeadsZoneCounts?.CASA_RABAT_ZONE ?? 0})
            </option>
            <option value="CASABLANCA">
              🏙️ Casablanca &amp; quartiers ({newLeadsZoneCounts?.CASABLANCA ?? 0})
            </option>
            <option value="RABAT_SALE_TEMARA">
              🏛️ Rabat · Salé · Témara · Tamesna ({newLeadsZoneCounts?.RABAT_SALE_TEMARA ?? 0})
            </option>
            <option value="AXE_COTIER">
              🌊 Mohammedia · Bouznika · Skhirat · Benslimane ({newLeadsZoneCounts?.AXE_COTIER ?? 0})
            </option>
            <option value="ENVIRONS_CASA">
              🛣️ Environs Casa (Bouskoura, Berrechid, Soualem…) ({newLeadsZoneCounts?.ENVIRONS_CASA ?? 0})
            </option>
            <option value="ALL">
              🌍 Toutes les villes ({newLeadsZoneCounts?.ALL ?? 0})
            </option>
          </select>
        </div>
      )}

      {/* Interactive Date Filter Strip for Training Fixed / Scheduled Column */}
      {(columnId === "Training fixed" || columnId === "Scheduled") && onTrainingDateFilterChange && (
        <div
          className="px-3 py-2 bg-emerald-50/70 border-b border-emerald-100/80 flex flex-col gap-1.5 cursor-default"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Quick Filter Buttons & Clear */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onTrainingDateFilterChange("TODAY")}
                className={`px-2.5 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer shrink-0 ${
                  trainingDateFilter === "TODAY"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                }`}
                title="Aujourd'hui"
              >
                Aujourd&apos;hui
              </button>
              <button
                type="button"
                onClick={() => onTrainingDateFilterChange("ALL")}
                className={`px-2.5 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer shrink-0 ${
                  trainingDateFilter === "ALL"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                }`}
                title="Toutes les dates"
              >
                Toutes ({totalTrainingFixedCount || safeLeads.length})
              </button>
            </div>
            {trainingDateFilter && trainingDateFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => onTrainingDateFilterChange("ALL")}
                className="text-3xs text-slate-400 hover:text-rose-600 font-bold px-1 py-0.5 rounded cursor-pointer"
                title="Effacer filtre date"
              >
                ✕ Effacer
              </button>
            )}
          </div>

          {/* Date Picker Input (Full width, never cuts off) */}
          <div className="relative w-full">
            <input
              type="date"
              value={
                trainingDateFilter &&
                trainingDateFilter !== "ALL" &&
                trainingDateFilter !== "TODAY" &&
                trainingDateFilter !== "TOMORROW"
                  ? trainingDateFilter
                  : ""
              }
              onChange={(e) => onTrainingDateFilterChange(e.target.value || "ALL")}
              className="w-full bg-white border border-emerald-200 rounded-lg px-2.5 py-1 text-2xs font-bold text-slate-800 outline-none focus:ring-1 focus:ring-emerald-500 shadow-3xs cursor-pointer"
              title="Choisir une date spécifique"
            />
          </div>

          {/* Quick Date Pills */}
          {availableTrainingDates && availableTrainingDates.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none pt-0.5">
              {availableTrainingDates.slice(0, 7).map((qd) => (
                <button
                  key={qd.date}
                  type="button"
                  onClick={() => onTrainingDateFilterChange(qd.date)}
                  className={`px-2 py-0.5 rounded-md text-3xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    trainingDateFilter === qd.date
                      ? "bg-emerald-700 text-white shadow-2xs"
                      : "bg-emerald-100/90 text-emerald-900 hover:bg-emerald-200 border border-emerald-200/60"
                  }`}
                >
                  {qd.label} ({qd.count})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Drop Zone + Card List */}
      <div
        onScroll={handleColumnScroll}
        className="flex-1 p-3 space-y-2.5 overflow-y-auto max-h-[calc(100vh-14.5rem)]"
      >
        {/* Goal Achieved Compact Victory Ribbon */}
        {isNewLeadsColumn && isDailyGoalAchieved && (
          <div className="p-2.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100/70 border border-emerald-300 rounded-2xl shadow-2xs mb-2 transition-all">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-base leading-none shrink-0">🏆</span>
                <div className="min-w-0">
                  <p className="text-[11px] font-black uppercase text-emerald-950 tracking-tight whitespace-nowrap">
                    Objectif Atteint !
                  </p>
                  <p className="text-[10px] font-bold text-emerald-700 font-mono leading-none mt-0.5 whitespace-nowrap">
                    {dailyTrainingFixedToday} / {dailyTrainingTarget} fixées ✅
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGoalBannerExpanded(!isGoalBannerExpanded)}
                className="px-2 py-1 rounded-lg text-3xs font-bold text-emerald-800 bg-white/90 hover:bg-white border border-emerald-200 shadow-3xs transition-all cursor-pointer shrink-0"
              >
                {isGoalBannerExpanded ? "Réduire" : "Détails"}
              </button>
            </div>

            {isGoalBannerExpanded && (
              <div className="mt-2.5 pt-2 border-t border-emerald-200/70 space-y-1.5 animate-fadeIn">
                <p className="text-3xs text-emerald-800 font-medium leading-snug">
                  Bravo à l&apos;équipe pour avoir dépassé la cible du jour ! 🚀
                </p>
                <div className="bg-white/95 p-2 rounded-xl border border-emerald-200 space-y-1 text-3xs font-bold text-emerald-900 shadow-3xs">
                  <div className="flex justify-between items-center">
                    <span>🎯 Formations fixées :</span>
                    <span className="text-emerald-700 font-mono font-black">{dailyTrainingFixedToday} / {dailyTrainingTarget}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>📞 Appels passés :</span>
                    <span className="text-slate-800 font-mono font-black">{callsDoneToday} appels</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <SortableContext
          items={visibleLeadIds}
          strategy={verticalListSortingStrategy}
        >
          {visibleLeads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              onClick={() => onCardClick(lead)}
              onLeadUpdate={onLeadUpdate}
              isSelected={selectedSet.has(lead.id)}
              onToggleSelect={() => onToggleSelectLead?.(lead.id)}
            />
          ))}
        </SortableContext>

        {hasMoreCards && (
          <button
            type="button"
            onClick={() =>
              setVisibleCount((prev) => Math.min(safeLeads.length, prev + LOAD_MORE_STEP))
            }
            className="w-full py-2 px-3 rounded-xl text-xs font-bold text-slate-600 bg-white/80 hover:bg-white border border-slate-200/80 shadow-3xs transition-colors cursor-pointer"
          >
            Afficher plus ({visibleLeads.length} / {safeLeads.length})
          </button>
        )}

        {/* Empty state */}
        {safeLeads.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400/80">
            <Inbox className="w-10 h-10 mb-3 stroke-[1.5]" />
            <p className="text-[11px] font-medium tracking-wide uppercase">No Cards Here</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default React.memo(KanbanColumnComponent);
