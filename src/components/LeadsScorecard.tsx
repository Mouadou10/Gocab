"use client";

import React, { useState, useEffect } from 'react';
import { getMoroccanWorkingDays, isScheduledDateToday } from '@/lib/moroccoCalendar';
import { TargetSnapshot, getTargetForDate, getTargetsForRange, parseTargetHistory } from '@/lib/target-history';

interface LeadsScorecardProps {
  leads: any[];
  onSelectStatus?: (status: string) => void;
  selectedDate?: string;
  onDateChange?: (date: string) => void;
  cityFilter?: string;
}

function LeadsScorecardComponent({
  leads,
  onSelectStatus,
  selectedDate,
  onDateChange,
  cityFilter,
}: LeadsScorecardProps) {
  const [internalDateFilter, setInternalDateFilter] = useState<string>(() => {
    if (selectedDate !== undefined) return selectedDate;
    if (typeof window !== "undefined") {
      const saved = sessionStorage.getItem("gocab_leads_date_filter");
      if (saved !== null) return saved;
    }
    return new Date().toISOString().split("T")[0];
  });

  const dateFilter = selectedDate !== undefined ? selectedDate : internalDateFilter;

  const setDateFilter = (newVal: string) => {
    setInternalDateFilter(newVal);
    onDateChange?.(newVal);
  };

  const [dailyCallsTarget, setDailyCallsTarget] = useState(153);
  const [dailyTrainingTarget, setDailyTrainingTarget] = useState(46);
  const [targetConversionRate, setTargetConversionRate] = useState(20);
  const [targetHistory, setTargetHistory] = useState<TargetSnapshot[]>([]);
  const [currentTargets, setCurrentTargets] = useState<any>(null);

  useEffect(() => {
    // Only set default if no date was supplied and no internal date exists
    if (selectedDate === undefined && !internalDateFilter) {
      const today = new Date().toISOString().split("T")[0];
      setInternalDateFilter(today);
    }

    // Fetch objectives and date-effective history from Settings parameters
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        if (data.settings?.department_target_history) {
          const parsedHistory = parseTargetHistory(data.settings.department_target_history);
          setTargetHistory(parsedHistory);
        }
        if (data.settings?.department_weekly_targets) {
          try {
            const targets = JSON.parse(data.settings.department_weekly_targets);
            setCurrentTargets(targets);
            if (targets.target_daily_calls) {
              setDailyCallsTarget(Number(targets.target_daily_calls));
            } else if (targets.target_weekly_leads) {
              setDailyCallsTarget(Math.ceil(Number(targets.target_weekly_leads) / 6));
            }
            if (targets.target_daily_training_fixed) {
              setDailyTrainingTarget(Number(targets.target_daily_training_fixed));
            }
            if (targets.target_lead_conversion_rate) {
              setTargetConversionRate(Number(targets.target_lead_conversion_rate));
            }
          } catch (e) {
            console.error("Failed to parse department_weekly_targets", e);
          }
        }
      })
      .catch(console.error);
  }, []);

  // Format display date
  const nowDate = new Date();
  const todayStr = nowDate.toISOString().split('T')[0];
  const todayLocalStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = yesterdayDate.toISOString().split('T')[0];

  const isToday =
    dateFilter === "TODAY" ||
    dateFilter === todayStr ||
    dateFilter === todayLocalStr;
  const isYesterday = dateFilter === yesterdayStr;
  const isAllTime = !dateFilter || dateFilter === "ALL";
  const isRangeFilter = Boolean(
    dateFilter &&
      dateFilter.includes("..") &&
      /^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}$/.test(dateFilter)
  );
  const [rawRangeStart, rawRangeEnd] = isRangeFilter
    ? dateFilter.split("..")
    : [
        /^\d{4}-\d{2}-\d{2}$/.test(dateFilter) ? dateFilter : "",
        /^\d{4}-\d{2}-\d{2}$/.test(dateFilter) ? dateFilter : "",
      ];
  const rangeStart = rawRangeStart && rawRangeEnd && rawRangeStart > rawRangeEnd ? rawRangeEnd : rawRangeStart;
  const rangeEnd = rawRangeStart && rawRangeEnd && rawRangeStart > rawRangeEnd ? rawRangeStart : rawRangeEnd;

  const daysAgoStr = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString().split("T")[0];
  };
  const last7Range = `${daysAgoStr(6)}..${todayStr}`;
  const last30Range = `${daysAgoStr(29)}..${todayStr}`;
  const isLast7 = dateFilter === last7Range;
  const isLast30 = dateFilter === last30Range;

  const [historicalStats, setHistoricalStats] = useState<{
    date: string;
    city: string;
    totalCalled: number;
    trainingFixed: number;
    statusCounts: Record<string, number>;
    trainingFixedLeads?: any[];
  } | null>(null);
  const [showTrainingFixedModal, setShowTrainingFixedModal] = useState(false);
  const [trainingModalSearch, setTrainingModalSearch] = useState("");

  useEffect(() => {
    const isSingleHistorical = !isAllTime && !isToday && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter);
    if (!isSingleHistorical && !isRangeFilter) {
      setHistoricalStats(null);
      return;
    }

    let cancelled = false;
    const params = new URLSearchParams();
    if (isRangeFilter) {
      params.set('startDate', rangeStart);
      params.set('endDate', rangeEnd);
    } else {
      params.set('date', dateFilter);
    }
    if (cityFilter) params.set('city', cityFilter);

    fetch(`/api/leads/scorecard-history?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.totalCalled === 'number') {
          setHistoricalStats({
            date: dateFilter,
            city: cityFilter || '',
            totalCalled: data.totalCalled,
            trainingFixed: data.trainingFixed,
            statusCounts: data.statusCounts || {},
            trainingFixedLeads: Array.isArray(data.trainingFixedLeads) ? data.trainingFixedLeads : [],
          });
        }
      })
      .catch(console.error);

    return () => {
      cancelled = true;
    };
  }, [dateFilter, cityFilter, isAllTime, isToday, isRangeFilter, rangeStart, rangeEnd]);

  // Filter called leads by the date they were actually called (status_changed_at)
  // Unified counter strictly aligned with KanbanBoard metrics
  const isMatchForFilter = (dateVal: any): boolean => {
    if (!dateVal) return false;
    if (isAllTime) return true;
    if (isToday) return isScheduledDateToday(dateVal);

    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return false;
      const dIso = d.toISOString().slice(0, 10);
      const localDStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (isRangeFilter && rangeStart && rangeEnd) {
        return (dIso >= rangeStart && dIso <= rangeEnd) || (localDStr >= rangeStart && localDStr <= rangeEnd);
      }
      const dFr = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
      return (
        dIso === dateFilter ||
        localDStr === dateFilter ||
        dFr === dateFilter
      );
    } catch {
      return false;
    }
  };

  const calledLeads = leads.filter(l => {
    if (l.board_column === 'NEW_LEADS' && !l.brand_status) return false; // Untouched leads
    if (!l.status_changed_at) return false; // No timestamp yet (legacy data)

    // Respect active city filter if provided
    if (cityFilter && (!l.city || !l.city.toLowerCase().includes(cityFilter.toLowerCase()))) {
      return false;
    }

    // Leads page workflow: either BRAND_PRE_FILTER or TRAINING_PIPELINE or VEHICLE_ASSIGNMENT or Training fixed
    const isLeadsWorkflow =
      l.board_column === 'BRAND_PRE_FILTER' ||
      l.board_column === 'TRAINING_PIPELINE' ||
      l.board_column === 'VEHICLE_ASSIGNMENT' ||
      (l.brand_status || '').toLowerCase() === 'training fixed';
    if (!isLeadsWorkflow) return false;

    return isMatchForFilter(l.status_changed_at);
  });

  const useHistorical = Boolean(
    historicalStats &&
      historicalStats.date === dateFilter &&
      historicalStats.city === (cityFilter || '')
  );

  const totalCalled = useHistorical ? historicalStats!.totalCalled : calledLeads.length;

  // Training conversions for filtered set (marked "Training fixed", graduated to training, or assigned vehicle on this date)
  const liveTrainingFixedLeads = calledLeads
    .filter(
      l =>
        (l.brand_status || '').toLowerCase() === 'training fixed' ||
        l.board_column === 'TRAINING_PIPELINE' ||
        l.board_column === 'VEHICLE_ASSIGNMENT' ||
        Boolean(l.training_status)
    )
    .sort(
      (a, b) =>
        new Date(b.status_changed_at || 0).getTime() -
        new Date(a.status_changed_at || 0).getTime()
    );
  const trainingFixedLeads = useHistorical
    ? historicalStats!.trainingFixedLeads || []
    : liveTrainingFixedLeads;
  const liveTrainingFixed = liveTrainingFixedLeads.length;
  const trainingFixed = useHistorical ? historicalStats!.trainingFixed : liveTrainingFixed;

  const filteredModalLeads = trainingFixedLeads.filter((l: any) => {
    const q = trainingModalSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (l.raw_name || "").toLowerCase().includes(q) ||
      (l.sanitized_phone || "").toLowerCase().includes(q) ||
      (l.city || "").toLowerCase().includes(q) ||
      (l.handled_by || "").toLowerCase().includes(q) ||
      (l.training_status || l.brand_status || "").toLowerCase().includes(q)
    );
  });

  const displayDate = isToday
    ? "Aujourd'hui"
    : isYesterday
    ? "Hier"
    : isAllTime
    ? "Tout l'historique"
    : isRangeFilter && rangeStart && rangeEnd
    ? `Du ${new Date(rangeStart + 'T12:00:00').toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
      })} au ${new Date(rangeEnd + 'T12:00:00').toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}`
    : new Date(dateFilter + 'T12:00:00').toLocaleDateString('fr-FR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

  // Dynamic Target Scaling based on Date-Effective Targets & Moroccan Calendar
  let workingDays = 1;
  let scaledCallsTarget = dailyCallsTarget;
  let activeTrainingTarget = dailyTrainingTarget;
  let activeConversionRateTarget = targetConversionRate;
  let targetLabel = `/ ${dailyCallsTarget} cible du jour`;
  let rhythmLabel = 'Rythme journalier';

  if (isAllTime) {
    let minDate: Date | null = null;
    let maxDate: Date | null = null;
    calledLeads.forEach(l => {
      if (l.status_changed_at) {
        const d = new Date(l.status_changed_at);
        if (!isNaN(d.getTime())) {
          if (!minDate || d < minDate) minDate = d;
          if (!maxDate || d > maxDate) maxDate = d;
        }
      }
    });
    if (minDate && maxDate) {
      const rangeTargets = getTargetsForRange(minDate, maxDate, targetHistory, currentTargets);
      workingDays = rangeTargets.workingDays;
      scaledCallsTarget = rangeTargets.scaledCallsTarget;
      activeTrainingTarget = rangeTargets.scaledTrainingTarget;
      activeConversionRateTarget = rangeTargets.targetLeadConversionRate;
      targetLabel = `/ ${scaledCallsTarget} cible (${workingDays}j)`;
      rhythmLabel = `Rythme global (${workingDays}j ouvrés)`;
    }
  } else if (isRangeFilter && rangeStart && rangeEnd) {
    const startObj = new Date(`${rangeStart}T00:00:00.000Z`);
    const endObj = new Date(`${rangeEnd}T23:59:59.999Z`);
    const rangeTargets = getTargetsForRange(startObj, endObj, targetHistory, currentTargets);
    workingDays = rangeTargets.workingDays;
    scaledCallsTarget = rangeTargets.scaledCallsTarget;
    activeTrainingTarget = rangeTargets.scaledTrainingTarget;
    activeConversionRateTarget = rangeTargets.targetLeadConversionRate;
    targetLabel = `/ ${scaledCallsTarget} cible (${workingDays}j)`;
    rhythmLabel = `Période (${workingDays}j ouvrés)`;
  } else if (dateFilter) {
    // Exact operational target fixed for this specific date (e.g. Yesterday = 80 calls & 24 fixed; Today = 133 calls & 40 fixed)
    const dayTarget = getTargetForDate(dateFilter, targetHistory, currentTargets);
    scaledCallsTarget = dayTarget.target_daily_calls;
    activeTrainingTarget = dayTarget.target_daily_training_fixed;
    activeConversionRateTarget = dayTarget.target_lead_conversion_rate || targetConversionRate;
    targetLabel = `/ ${scaledCallsTarget} cible du jour`;
    rhythmLabel = isToday ? 'Rythme journalier' : isYesterday ? 'Bilan d\'hier' : `Bilan du ${displayDate}`;
  }

  const rawCallProgress = scaledCallsTarget > 0 ? (totalCalled / scaledCallsTarget) * 100 : 0;
  const callProgress = Math.min(rawCallProgress, 100);

  const rawFixedProgress = activeTrainingTarget > 0 ? (trainingFixed / activeTrainingTarget) * 100 : 0;
  const fixedProgress = Math.min(rawFixedProgress, 100);

  const conversionRateNum = totalCalled > 0 ? (trainingFixed / totalCalled) * 100 : 0;
  const conversionRate = conversionRateNum.toFixed(1);

  // Status breakdown
  const liveStatusCounts: Record<string, number> = {};
  calledLeads.forEach(lead => {
    const status = lead.brand_status || lead.board_column;
    liveStatusCounts[status] = (liveStatusCounts[status] || 0) + 1;
  });
  const statusCounts = useHistorical ? historicalStats!.statusCounts : liveStatusCounts;

  const statusConfig: {
    key: string;
    label: string;
    count: number;
    colorClasses: string;
    dotColor: string;
  }[] = [
    {
      key: 'Training fixed',
      label: 'Formation Fixée',
      count: trainingFixed,
      colorClasses: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/90 hover:border-emerald-300',
      dotColor: 'bg-emerald-500',
    },
    {
      key: 'No response 1',
      label: 'NRP 1 (Sans rép.)',
      count: statusCounts['No response 1'] || 0,
      colorClasses: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/90 hover:border-amber-300',
      dotColor: 'bg-amber-500',
    },
    {
      key: 'No response 2',
      label: 'NRP 2 (Sans rép.)',
      count: statusCounts['No response 2'] || 0,
      colorClasses: 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100/90 hover:border-orange-300',
      dotColor: 'bg-orange-500',
    },
    {
      key: 'To Recall',
      label: 'À Rappeler',
      count: statusCounts['To Recall'] || 0,
      colorClasses: 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100/90 hover:border-purple-300',
      dotColor: 'bg-purple-500',
    },
    {
      key: 'Not interested',
      label: 'Pas Intéressé',
      count: statusCounts['Not interested'] || 0,
      colorClasses: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100/90 hover:border-rose-300',
      dotColor: 'bg-rose-500',
    },
    {
      key: 'Wrong number',
      label: 'Faux Numéro',
      count: statusCounts['Wrong number'] || 0,
      colorClasses: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100/90 hover:border-sky-300',
      dotColor: 'bg-sky-500',
    },
    {
      key: 'Hors zone',
      label: 'Hors Zone',
      count: statusCounts['Hors zone'] || 0,
      colorClasses: 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100/90 hover:border-indigo-300',
      dotColor: 'bg-indigo-500',
    },
    {
      key: 'Already a client',
      label: 'Déjà Client',
      count: statusCounts['Already a client'] || 0,
      colorClasses: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/80 hover:border-slate-300',
      dotColor: 'bg-slate-400',
    },
  ];

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 mb-5 transition-all">
      {/* Top Header Row */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 mb-5 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-navy/5 text-navy">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                </svg>
              </span>
              Performance Prospection & Appels
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-3xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/70">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {isToday ? "En direct" : "Archive"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
            <span>Compteur Prospection (Agent Acquisition) —</span>
            <span className="font-semibold text-slate-800 capitalize">{displayDate}</span>
            {cityFilter && (
              <>
                <span className="text-slate-300">•</span>
                <span className="font-bold text-navy bg-navy/10 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                  <span>📍</span>
                  <span>{cityFilter}</span>
                </span>
              </>
            )}
            <span className="text-slate-300">•</span>
            <span>{totalCalled} appels / qualifications</span>
          </p>
        </div>

        {/* Date Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Preset Buttons */}
          <div className="inline-flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/70 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setDateFilter(todayStr)}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                isToday
                  ? "bg-white text-navy font-bold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={() => setDateFilter(yesterdayStr)}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                isYesterday
                  ? "bg-white text-navy font-bold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Hier
            </button>
            <button
              type="button"
              onClick={() => setDateFilter(last7Range)}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                isLast7
                  ? "bg-white text-navy font-bold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              7j
            </button>
            <button
              type="button"
              onClick={() => setDateFilter(last30Range)}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                isLast30
                  ? "bg-white text-navy font-bold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              30j
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                isAllTime
                  ? "bg-white text-navy font-bold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Tout
            </button>
          </div>

          {/* Date Range Picker Inputs (From → To) */}
          <div className="relative flex items-center gap-1.5 bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-2 py-1 shadow-2xs transition-all">
            <span className="text-[10px] font-bold text-slate-400 uppercase pl-0.5">Du</span>
            <input
              type="date"
              value={rangeStart}
              onChange={(e) => {
                const nextStart = e.target.value;
                if (!nextStart) {
                  setDateFilter('');
                  return;
                }
                if (rangeEnd && rangeEnd !== nextStart) {
                  const s = nextStart <= rangeEnd ? nextStart : rangeEnd;
                  const en = nextStart <= rangeEnd ? rangeEnd : nextStart;
                  setDateFilter(`${s}..${en}`);
                } else {
                  setDateFilter(nextStart);
                }
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              title="Date de début"
            />
            <span className="text-[10px] font-bold text-slate-400 uppercase">Au</span>
            <input
              type="date"
              value={rangeEnd}
              onChange={(e) => {
                const nextEnd = e.target.value;
                if (!nextEnd) {
                  setDateFilter(rangeStart || '');
                  return;
                }
                if (rangeStart && rangeStart !== nextEnd) {
                  const s = rangeStart <= nextEnd ? rangeStart : nextEnd;
                  const en = rangeStart <= nextEnd ? nextEnd : rangeStart;
                  setDateFilter(`${s}..${en}`);
                } else {
                  setDateFilter(nextEnd);
                }
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              title="Date de fin"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors text-xs font-bold cursor-pointer"
                title="Effacer filtre de date"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Hero Metric Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Card 1: Appels du Jour */}
        <div className="md:col-span-3 bg-gradient-to-br from-slate-50/80 via-white to-slate-50/40 rounded-xl p-4 border border-slate-200/80 flex flex-col justify-between shadow-2xs hover:shadow-xs transition-shadow">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
              <span className="flex items-center gap-1.5">
                <span>📞</span>
                <span>Appels Réalisés</span>
              </span>
              <span className={`px-2 py-0.5 rounded-full text-3xs font-extrabold ${
                rawCallProgress >= 100
                  ? "bg-emerald-100 text-emerald-800"
                  : rawCallProgress >= 50
                  ? "bg-blue-100 text-blue-800"
                  : "bg-amber-100 text-amber-800"
              }`}>
                {rawCallProgress.toFixed(0)}%
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-2.5">
              <span className="text-3xl font-black text-slate-900 tracking-tight font-mono">
                {totalCalled}
              </span>
              <span className="text-xs font-semibold text-slate-400">
                {targetLabel}
              </span>
            </div>

            {/* Visual Progress Bar */}
            <div className="w-full bg-slate-200/80 rounded-full h-2.5 overflow-hidden p-0.5 shadow-inner">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  rawCallProgress >= 100
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-xs'
                    : rawCallProgress >= 50
                    ? 'bg-gradient-to-r from-blue-500 to-indigo-500'
                    : 'bg-gradient-to-r from-amber-400 to-orange-500'
                }`}
                style={{ width: `${callProgress}%` }}
              />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-3xs text-slate-500 font-medium">
            <span>{rhythmLabel}</span>
            <span className={`font-bold ${rawCallProgress >= 100 ? 'text-emerald-700' : 'text-slate-700'}`}>
              {rawCallProgress >= 100 ? '🔥 Objectif atteint' : `${Math.max(0, scaledCallsTarget - totalCalled)} restants`}
            </span>
          </div>
        </div>

        {/* Card 2: Formations Fixées (Volume & Taux de Conversion) — Clickable for Lead Details */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setTrainingModalSearch("");
            setShowTrainingFixedModal(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setTrainingModalSearch("");
              setShowTrainingFixedModal(true);
            }
          }}
          title="Cliquer pour voir le détail des leads Formation Fixée"
          className="md:col-span-3 bg-gradient-to-br from-emerald-50/40 via-white to-slate-50/40 rounded-xl p-4 border border-emerald-200/60 hover:border-emerald-400 hover:ring-2 hover:ring-emerald-200/60 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
              <span className="flex items-center gap-1.5 text-emerald-900">
                <span>🎯</span>
                <span>Formations Fixées</span>
              </span>
              <span className={`px-2 py-0.5 rounded-full text-3xs font-extrabold ${
                rawFixedProgress >= 100
                  ? "bg-emerald-100 text-emerald-800"
                  : rawFixedProgress >= 50
                  ? "bg-blue-100 text-blue-800"
                  : "bg-amber-100 text-amber-800"
              }`}>
                {rawFixedProgress.toFixed(0)}% de l&apos;obj.
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-2.5">
              <span className="text-3xl font-black text-emerald-700 tracking-tight font-mono">
                {trainingFixed}
              </span>
              <span className="text-xs font-semibold text-slate-400">
                / {activeTrainingTarget} cible
              </span>
              <span className="ml-auto text-3xs font-extrabold text-emerald-800 bg-emerald-100/80 border border-emerald-200/60 px-2 py-0.5 rounded-md">
                Taux {conversionRate}% (Obj. {activeConversionRateTarget}%)
              </span>
            </div>

            {/* Visual Progress Bar proportional to actual volume objective (e.g. 17 / 46 = 37%) */}
            <div className="w-full bg-slate-200/80 rounded-full h-2.5 overflow-hidden p-0.5 shadow-inner">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  rawFixedProgress >= 100
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-xs'
                    : rawFixedProgress >= 50
                    ? 'bg-gradient-to-r from-blue-500 to-teal-400'
                    : 'bg-gradient-to-r from-amber-400 to-emerald-500'
                }`}
                style={{
                  width: `${fixedProgress}%`,
                }}
              />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-emerald-100/60 flex items-center justify-between text-3xs text-slate-500 font-medium gap-1">
            <span>{trainingFixed} sur {totalCalled} leads qualifiés</span>
            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 group-hover:underline">
              <span>Voir détail</span>
              <span>↗</span>
            </span>
          </div>
        </div>

        {/* Card 3: Répartition des Statuts (Status Breakdown Interactive Triage) */}
        <div className="md:col-span-6 bg-gradient-to-br from-slate-50/60 via-white to-slate-50/30 rounded-xl p-4 border border-slate-200/80 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <span>📊</span>
                <span>Répartition des Retours d&apos;Appels</span>
              </div>
              <span className="text-3xs text-navy/80 font-bold bg-navy/5 px-2 py-0.5 rounded-full border border-navy/10 flex items-center gap-1">
                <span>⚡</span>
                <span>Cliquez pour amener la colonne en 2ᵉ place</span>
              </span>
            </div>

            {/* Status Pills Grid */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {statusConfig.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectStatus?.(item.key)}
                  className={`group relative text-xs font-bold px-2.5 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2 ${item.colorClasses} active:scale-95 shadow-2xs`}
                  title={`Placer la colonne "${item.label}" en 2ᵉ position pour traiter ces ${item.count} leads`}
                >
                  <span className={`w-2 h-2 rounded-full ${item.dotColor} shrink-0 group-hover:scale-125 transition-transform`} />
                  <span className="leading-none">{item.label}</span>
                  <span className="font-mono font-black text-3xs px-1.5 py-0.5 rounded-md bg-white/80 border border-black/5 shadow-3xs leading-none">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-3xs text-slate-400">
            <span>Total retours journaliers : {totalCalled}</span>
            <span className="font-medium text-slate-500">Triage rapide par colonne Kanban</span>
          </div>
        </div>
      </div>
      {/* Training Fixed Leads Detail Modal */}
      {showTrainingFixedModal && (
        <div
          onClick={() => setShowTrainingFixedModal(false)}
          className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <span>🎯</span>
                  <span>Détail des Formations Fixées ({trainingFixed})</span>
                </h3>
                <p className="text-xs text-emerald-100 mt-0.5 capitalize">
                  {displayDate}
                  {cityFilter ? ` · 📍 ${cityFilter}` : ""}
                  {" · "}
                  {trainingFixed} sur {totalCalled} leads qualifiés ({conversionRate}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTrainingFixedModal(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold cursor-pointer transition"
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>

            {/* Search Bar */}
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <input
                type="text"
                value={trainingModalSearch}
                onChange={(e) => setTrainingModalSearch(e.target.value)}
                placeholder="Rechercher par nom, téléphone, ville, agent ou statut..."
                className="flex-1 min-w-[220px] bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
              <span className="text-xs font-semibold text-slate-500">
                {filteredModalLeads.length} résultat(s)
              </span>
            </div>

            {/* Leads Table */}
            <div className="flex-1 overflow-y-auto">
              {filteredModalLeads.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  Aucun lead &quot;Formation Fixée&quot; trouvé pour ce filtre.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-100/95 backdrop-blur-xs text-[11px] uppercase tracking-wider text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10">#</th>
                      <th className="py-2.5 px-3">Lead / Chauffeur</th>
                      <th className="py-2.5 px-3">Téléphone</th>
                      <th className="py-2.5 px-3">Ville</th>
                      <th className="py-2.5 px-3">Agent</th>
                      <th className="py-2.5 px-3">Date Formation</th>
                      <th className="py-2.5 px-3">Statut Actuel</th>
                      <th className="py-2.5 px-3 text-right">Heure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredModalLeads.map((lead: any, idx: number) => {
                      const cleanPhone = String(lead.sanitized_phone || "").replace(/\D/g, "");
                      const currentStatus =
                        lead.training_status || lead.brand_status || lead.board_column || "Training fixed";
                      const trainingDateStr = lead.reminder_date
                        ? new Date(lead.reminder_date).toLocaleDateString("fr-FR", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "—";
                      const qualifiedTimeStr = lead.status_changed_at
                        ? new Date(lead.status_changed_at).toLocaleTimeString("fr-FR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—";
                      const agentLabel = lead.handled_by
                        ? String(lead.handled_by).split("@")[0]
                        : "—";

                      return (
                        <tr
                          key={lead.id || idx}
                          className="hover:bg-emerald-50/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono text-slate-400 font-semibold">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {lead.raw_name || "Sans nom"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                            {lead.sanitized_phone ? (
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={`tel:${lead.sanitized_phone}`}
                                  className="hover:text-emerald-700 hover:underline"
                                >
                                  {lead.sanitized_phone}
                                </a>
                                {cleanPhone && (
                                  <a
                                    href={`https://wa.me/${cleanPhone}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans font-bold hover:bg-emerald-100"
                                    title="Ouvrir WhatsApp"
                                  >
                                    WA
                                  </a>
                                )}
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {lead.city || "—"}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 capitalize">
                            {agentLabel}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                            {trainingDateStr}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                              {currentStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-500 whitespace-nowrap">
                            {qualifiedTimeStr}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default React.memo(LeadsScorecardComponent);
