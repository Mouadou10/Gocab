"use client";

import React, { useState, useEffect } from 'react';
import { getMoroccanWorkingDays } from '@/lib/moroccoCalendar';
import { TargetSnapshot, getTargetForDate, getTargetsForRange, parseTargetHistory } from '@/lib/target-history';

/**
 * TrainingScorecard — shows daily training pipeline metrics.
 * 
 * The progress bar tracks leads that reached "Accept offer", "Preorder",
 * or "VEHICLE_ASSIGNMENT" (the conversion goal of the training pipeline).
 * Filters by the date the lead's training_status was last changed.
 */
interface TrainingScorecardProps {
  leads: any[];
  onSelectStatus?: (status: string) => void;
  selectedDate?: string;
  onDateChange?: (date: string) => void;
}

function TrainingScorecardComponent({
  leads,
  onSelectStatus,
  selectedDate,
  onDateChange,
}: TrainingScorecardProps) {
  const parseInitialDate = () => {
    if (selectedDate !== undefined) {
      if (!selectedDate || selectedDate === 'ALL') return { start: '', end: '' };
      if (selectedDate === 'TODAY') {
        const today = new Date().toISOString().split('T')[0];
        return { start: today, end: today };
      }
      if (selectedDate === 'TOMORROW') {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tStr = tomorrow.toISOString().split('T')[0];
        return { start: tStr, end: tStr };
      }
      if (selectedDate.includes('..')) {
        const [s, e] = selectedDate.split('..');
        return { start: s || '', end: e || '' };
      }
      return { start: selectedDate, end: selectedDate };
    }
    const today = new Date().toISOString().split('T')[0];
    return { start: today, end: today };
  };

  const initialDates = parseInitialDate();
  const [startDate, setStartDate] = useState<string>(initialDates.start);
  const [endDate, setEndDate] = useState<string>(initialDates.end);
  const [dailyPreordersTarget, setDailyPreordersTarget] = useState(9);
  const [targetConversionRate, setTargetConversionRate] = useState(25);
  const [targetHistory, setTargetHistory] = useState<TargetSnapshot[]>([]);
  const [currentTargets, setCurrentTargets] = useState<any>(null);

  // Synchronize internal date range with selectedDate prop from parent (KanbanBoard)
  useEffect(() => {
    if (selectedDate !== undefined) {
      if (!selectedDate || selectedDate === 'ALL') {
        setStartDate('');
        setEndDate('');
      } else if (selectedDate === 'TODAY') {
        const today = new Date().toISOString().split('T')[0];
        setStartDate(today);
        setEndDate(today);
      } else if (selectedDate === 'TOMORROW') {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tStr = tomorrow.toISOString().split('T')[0];
        setStartDate(tStr);
        setEndDate(tStr);
      } else if (selectedDate.includes('..')) {
        const [s, e] = selectedDate.split('..');
        setStartDate(s || '');
        setEndDate(e || '');
      } else {
        setStartDate(selectedDate);
        setEndDate(selectedDate);
      }
    }
  }, [selectedDate]);

  useEffect(() => {
    // If selectedDate wasn't passed, default to today
    if (selectedDate === undefined) {
      const today = new Date().toISOString().split('T')[0];
      setStartDate(today);
      setEndDate(today);
    }

    // Fetch objectives and date-effective history from Settings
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
            if (targets.target_daily_preorders !== undefined && targets.target_daily_preorders !== null) {
              setDailyPreordersTarget(Number(targets.target_daily_preorders));
            } else if (targets.target_kyc_completion_rate) {
              setDailyPreordersTarget(Math.ceil(Number(targets.target_kyc_completion_rate) / 6));
            }
            if (targets.target_kyc_completion_rate) {
              setTargetConversionRate(Number(targets.target_kyc_completion_rate));
            } else if (targets.target_lead_conversion_rate) {
              setTargetConversionRate(Number(targets.target_lead_conversion_rate));
            }
          } catch (e) {}
        }
      })
      .catch(console.error);
  }, [selectedDate]);

  const handleRangeChange = (newStart: string, newEnd: string) => {
    setStartDate(newStart);
    setEndDate(newEnd);

    if (!newStart && !newEnd) {
      onDateChange?.("ALL");
    } else if (newStart && newEnd && newStart === newEnd) {
      onDateChange?.(newStart);
    } else if (newStart && newEnd) {
      onDateChange?.(`${newStart}..${newEnd}`);
    } else if (newStart && !newEnd) {
      onDateChange?.(`${newStart}..`);
    } else if (!newStart && newEnd) {
      onDateChange?.(`..${newEnd}`);
    }
  };

  const handleToday = () => {
    const today = new Date().toISOString().split('T')[0];
    handleRangeChange(today, today);
  };

  const handleYesterday = () => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yStr = y.toISOString().split('T')[0];
    handleRangeChange(yStr, yStr);
  };

  const handleThisWeek = () => {
    const now = new Date();
    const day = now.getDay();
    const diff = day === 0 ? 6 : day - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - diff);
    const startStr = monday.toISOString().split('T')[0];
    const endStr = now.toISOString().split('T')[0];
    handleRangeChange(startStr, endStr);
  };

  const handleThisMonth = () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const startStr = firstDay.toISOString().split('T')[0];
    const endStr = now.toISOString().split('T')[0];
    handleRangeChange(startStr, endStr);
  };

  const handleAllTime = () => {
    handleRangeChange('', '');
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const isTodaySelected = startDate === todayStr && endDate === todayStr;

  const yDate = new Date();
  yDate.setDate(yDate.getDate() - 1);
  const yStr = yDate.toISOString().split('T')[0];
  const isYesterdaySelected = startDate === yStr && endDate === yStr;

  const nowForWeek = new Date();
  const dayOfWeek = nowForWeek.getDay();
  const diffWeek = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const mondayDate = new Date(nowForWeek);
  mondayDate.setDate(nowForWeek.getDate() - diffWeek);
  const isThisWeekSelected = startDate === mondayDate.toISOString().split('T')[0] && endDate === todayStr;

  const firstOfMonth = new Date(nowForWeek.getFullYear(), nowForWeek.getMonth(), 1);
  const isThisMonthSelected = startDate === firstOfMonth.toISOString().split('T')[0] && endDate === todayStr;

  const isAllTimeSelected = !startDate && !endDate;

  // Training leads are those in TRAINING_PIPELINE, VEHICLE_ASSIGNMENT, or explicitly marked Attended previously
  const safeLeads = Array.isArray(leads) ? leads : [];
  const trainingLeads = safeLeads.filter(l =>
    l.board_column === 'TRAINING_PIPELINE' ||
    l.board_column === 'VEHICLE_ASSIGNMENT' ||
    Boolean(l.attended_at)
  );

  // Conversion statuses — the goal of the training pipeline
  const CONVERSION_STATUSES = ['Assign vehicle', 'Accept offer', 'Preorder', 'VEHICLE_ASSIGNMENT'];

  // Attended statuses — all candidates who physically showed up to the training session
  // Synchronized 1:1 with the KPI performance analytics definition
  // Counting leads moved to "Pending" as physically present in the training session
  const ATTENDED_STATUSES = [
    'Attended',
    'Attended and not interested',
    'Pending',
    'Refused the offer',
    'Assign vehicle',
    'Preorder',
    'Accept offer',
  ];

  const isAttended = (l: any) => {
    const ts = (l.training_status || '').trim().toLowerCase();
    // Never count absent, no-response, or still-scheduled candidates as physically present
    if (
      ts === 'not attended' ||
      ts.includes('not attended') ||
      ts.includes('non présenté') ||
      ts.includes('non presente') ||
      ts.includes('absent') ||
      ts === 'scheduled' ||
      ts === 'no response'
    ) {
      return false;
    }
    // Strict rule: lead must be currently "Attended" OR previously marked "Attended" (attended_at set)
    // before moving to another status (e.g. Not interested, Refused the offer, Pending, Preorder, Assign vehicle).
    // Moving directly from Training fixed / Scheduled to another status does NOT count as present.
    return ts === 'attended' || Boolean(l.attended_at);
  };

  const inRange = (dStr: string | null | undefined) => {
    if (!dStr) return false;
    try {
      const d = new Date(dStr);
      if (isNaN(d.getTime())) return false;
      const iso = d.toISOString().split('T')[0];
      const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const check = (ymd: string) => {
        if (startDate && ymd < startDate) return false;
        if (endDate && ymd > endDate) return false;
        return true;
      };
      return check(iso) || check(local);
    } catch {
      return false;
    }
  };

  // Filter by date range: scheduled session date (reminder_date),
  // presence confirmation date, or attendance status change date.
  // Falls back to created_at if reminder_date is not set.
  const filteredLeads = trainingLeads.filter(lead => {
    if (!startDate && !endDate) return true;

    // 1. Scheduled session date in range
    if (lead.reminder_date && inRange(lead.reminder_date)) return true;
    // 2. Presence recorded in range
    if (lead.presence_confirmed_at && inRange(lead.presence_confirmed_at)) return true;
    // 3. Explicitly marked Attended in range
    if (lead.attended_at && inRange(lead.attended_at)) return true;
    // 4. Attended session status change in range
    if (isAttended(lead) && lead.status_changed_at && inRange(lead.status_changed_at)) return true;
    // 4. Fallback if no reminder_date
    if (!lead.reminder_date && lead.created_at && inRange(lead.created_at)) return true;

    return false;
  });

  const totalInTraining = filteredLeads.length;

  // Dedicated unique calls counter for Onboarding Specialist (Ayoub Gsaib):
  // Tracks all presence confirmation calls performed by Ayoub in the selected date range.
  const ayoubCalls = safeLeads.filter(lead => {
    if (!lead.presence_confirmed_at && !lead.presence_confirmed) return false;

    // Check presence_confirmed_at against date range
    if (lead.presence_confirmed_at) {
      try {
        const d = new Date(lead.presence_confirmed_at);
        if (!isNaN(d.getTime())) {
          const iso = d.toISOString().split('T')[0];
          const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          if (!startDate && !endDate) return true;
          const inRange = (ymd: string) => {
            if (startDate && ymd < startDate) return false;
            if (endDate && ymd > endDate) return false;
            return true;
          };
          return inRange(iso) || inRange(local);
        }
      } catch {}
    }

    // Fallback: If presence_confirmed is true but presence_confirmed_at is null (legacy records),
    // count if the lead's reminder_date is in range
    if (lead.presence_confirmed && lead.reminder_date) {
      try {
        const d = new Date(lead.reminder_date);
        if (!isNaN(d.getTime())) {
          const iso = d.toISOString().split('T')[0];
          if (!startDate && !endDate) return true;
          if (startDate && iso < startDate) return false;
          if (endDate && iso > endDate) return false;
          return true;
        }
      } catch {}
    }

    return false;
  });

  const ayoubCallsCount = ayoubCalls.length;

  // Presence confirmation calls count for the training session
  const presenceConfirmedCount = filteredLeads.filter(l => Boolean(l.presence_confirmed)).length;
  const presenceConfirmedPct = totalInTraining > 0 ? Math.round((presenceConfirmedCount / totalInTraining) * 100) : 0;

  const isConversionLead = (l: any) =>
    CONVERSION_STATUSES.includes(l.training_status) || l.board_column === 'VEHICLE_ASSIGNMENT';

  const isConversionInRange = (lead: any) => {
    if (!startDate && !endDate) return true;
    const convDate = lead.status_changed_at || lead.reminder_date || lead.created_at;
    return inRange(convDate);
  };

  const converted = trainingLeads.filter(l => isConversionLead(l) && isConversionInRange(l));
  const totalConverted = converted.length;

  // Attendance count (counting Pending as physically present)
  const attendedCount = filteredLeads.filter(isAttended).length;
  const attendanceRate = totalInTraining > 0 ? ((attendedCount / totalInTraining) * 100).toFixed(1) : '0';

  // ── Dynamic Period Scaling based on Date-Effective Targets & Moroccan Calendar ──
  let workingDays = 1;
  let activeDailyTarget = dailyPreordersTarget;
  let activeShowupRate = Number(currentTargets?.target_training_showup_rate) || 50;
  let activePreorderOfAttendedRate = Number(currentTargets?.target_preorder_conversion_rate) || 30;
  let scaled = dailyPreordersTarget;
  let periodTargetLabel = `/ ${dailyPreordersTarget} obj. jour`;
  let periodDescription = `${totalConverted} convertis en précommande / véhicule (cible : ${dailyPreordersTarget}/j)`;

  if (startDate && endDate) {
    if (startDate === endDate) {
      const dayTarget = getTargetForDate(startDate, targetHistory, currentTargets);
      activeDailyTarget = dayTarget.target_daily_preorders;
      activeShowupRate = dayTarget.target_training_showup_rate ?? 50;
      activePreorderOfAttendedRate = dayTarget.target_preorder_conversion_rate ?? 30;
      scaled = activeDailyTarget;
      workingDays = 1;
      periodTargetLabel = `/ ${scaled} obj. jour`;
      periodDescription = `${totalConverted} convertis en précommande / véhicule (cible : ${scaled}/j)`;
    } else {
      const rangeTargets = getTargetsForRange(startDate, endDate, targetHistory, currentTargets);
      workingDays = rangeTargets.workingDays;
      scaled = rangeTargets.scaledPreordersTarget;
      activeDailyTarget = rangeTargets.dailyPreordersTarget;
      activeShowupRate = rangeTargets.targetTrainingShowupRate ?? 50;
      activePreorderOfAttendedRate = rangeTargets.targetPreorderConversionRate ?? 30;
      if (isThisWeekSelected) {
        periodTargetLabel = `/ ${scaled} obj. semaine (${workingDays}j)`;
      } else if (isThisMonthSelected) {
        periodTargetLabel = `/ ${scaled} obj. mois (${workingDays}j)`;
      } else {
        periodTargetLabel = `/ ${scaled} obj. (${workingDays}j ouvrés)`;
      }
      periodDescription = `${totalConverted} convertis en précommande / véhicule (cible : ${scaled} sur ${workingDays} jours ouvrés)`;
    }
  } else if (isAllTimeSelected) {
    // All time: evaluate active span of training leads in Moroccan working days
    let minDate: Date | null = null;
    let maxDate: Date | null = null;
    trainingLeads.forEach(l => {
      const dStr = l.reminder_date || l.created_at;
      if (dStr) {
        const d = new Date(dStr);
        if (!isNaN(d.getTime())) {
          if (!minDate || d < minDate) minDate = d;
          if (!maxDate || d > maxDate) maxDate = d;
        }
      }
    });
    if (minDate && maxDate) {
      const rangeTargets = getTargetsForRange(minDate, maxDate, targetHistory, currentTargets);
      workingDays = rangeTargets.workingDays;
      scaled = rangeTargets.scaledPreordersTarget;
      activeDailyTarget = rangeTargets.dailyPreordersTarget;
      activeShowupRate = rangeTargets.targetTrainingShowupRate ?? 50;
      activePreorderOfAttendedRate = rangeTargets.targetPreorderConversionRate ?? 30;
    } else {
      workingDays = 1;
      scaled = dailyPreordersTarget;
    }
    periodTargetLabel = `/ ${scaled} obj. cumul (${workingDays}j)`;
    periodDescription = `${totalConverted} convertis en précommande / véhicule sur ${workingDays} jours ouvrés (cible : ${scaled})`;
  } else if (startDate && !endDate) {
    const rangeTargets = getTargetsForRange(startDate, new Date(), targetHistory, currentTargets);
    workingDays = rangeTargets.workingDays;
    scaled = rangeTargets.scaledPreordersTarget;
    activeShowupRate = rangeTargets.targetTrainingShowupRate ?? 50;
    activePreorderOfAttendedRate = rangeTargets.targetPreorderConversionRate ?? 30;
    periodTargetLabel = `/ ${scaled} obj. (${workingDays}j ouvrés)`;
    periodDescription = `${totalConverted} convertis en précommande / véhicule (cible : ${scaled} sur ${workingDays} jours)`;
  } else if (!startDate && endDate) {
    let minDate = new Date();
    trainingLeads.forEach(l => {
      const dStr = l.reminder_date || l.created_at;
      if (dStr) {
        const d = new Date(dStr);
        if (!isNaN(d.getTime()) && d < minDate) minDate = d;
      }
    });
    const rangeTargets = getTargetsForRange(minDate, endDate, targetHistory, currentTargets);
    workingDays = rangeTargets.workingDays;
    scaled = rangeTargets.scaledPreordersTarget;
    activeShowupRate = rangeTargets.targetTrainingShowupRate ?? 50;
    activePreorderOfAttendedRate = rangeTargets.targetPreorderConversionRate ?? 30;
    periodTargetLabel = `/ ${scaled} obj. (${workingDays}j ouvrés)`;
    periodDescription = `${totalConverted} convertis en précommande / véhicule (cible : ${scaled} sur ${workingDays} jours)`;
  }

  const activePreorderOfScheduledRate = Number(
    ((activeShowupRate * activePreorderOfAttendedRate) / 100).toFixed(1)
  );

  const periodTarget = scaled;
  const rawProgress = periodTarget > 0 ? (totalConverted / periodTarget) * 100 : 0;
  const progressWidth = Math.min(rawProgress, 100);

  const conversionRate = totalInTraining > 0
    ? ((totalConverted / totalInTraining) * 100).toFixed(1)
    : '0';

  const conversionPerAttendedRate = attendedCount > 0
    ? ((totalConverted / attendedCount) * 100).toFixed(1)
    : '0';

  // Status breakdown
  const statusCounts: Record<string, number> = {};
  filteredLeads.forEach(lead => {
    // Count converted leads (Preorder / Assign vehicle) strictly by conversion date below
    if (isConversionLead(lead)) return;
    const status = lead.training_status || lead.board_column;
    // For Scheduled leads, hide future dates if Today is selected
    if (status === 'Scheduled' || (!lead.training_status && lead.board_column === 'TRAINING_PIPELINE')) {
      if (lead.reminder_date && isTodaySelected) {
        try {
          const d = new Date(lead.reminder_date);
          if (!isNaN(d.getTime())) {
            const dateStr = d.toISOString().split('T')[0];
            if (dateStr !== todayStr) {
              return;
            }
          }
        } catch {}
      }
    }
    statusCounts[status] = (statusCounts[status] || 0) + 1;
  });
  converted.forEach(lead => {
    const status = lead.training_status || lead.board_column;
    statusCounts[status] = (statusCounts[status] || 0) + 1;
  });

  // Format display date or range
  let displayDate = 'All Time';
  if (startDate && endDate) {
    if (startDate === endDate) {
      displayDate = new Date(startDate + 'T12:00:00').toLocaleDateString('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
      });
    } else {
      const sFormatted = new Date(startDate + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric'
      });
      const eFormatted = new Date(endDate + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric'
      });
      displayDate = `${sFormatted} → ${eFormatted}`;
    }
  } else if (startDate && !endDate) {
    displayDate = `From ${new Date(startDate + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  } else if (!startDate && endDate) {
    displayDate = `Until ${new Date(endDate + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 mb-5 transition-all">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-5 gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-extrabold text-navy tracking-tight flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
              🎓
            </span>
            Performance Formation & Confirmations (Ayoub Gsaib)
          </h2>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
            <span>Compteur Onboarding Specialist (Ayoub Gsaib) — Date :</span>
            <span className="font-semibold text-slate-800">{displayDate}</span>
            <span className="text-slate-300">•</span>
            <span className="font-bold text-emerald-700">📞 {ayoubCallsCount} appel{ayoubCallsCount > 1 ? "s" : ""} réalisé{ayoubCallsCount > 1 ? "s" : ""}</span>
            <span className="text-slate-300">•</span>
            <span>{totalInTraining} candidats convoqués</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Start and End date inputs */}
          <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 shadow-2xs">
            <div className="flex items-center gap-1">
              <span className="text-xs font-semibold text-gray-500">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => handleRangeChange(e.target.value, endDate)}
                className="border border-gray-300 rounded px-1.5 py-0.5 text-xs text-gray-800 bg-white focus:ring-1 focus:ring-navy outline-none cursor-pointer"
                title="Start date"
              />
            </div>
            <span className="text-gray-400 text-xs font-bold">→</span>
            <div className="flex items-center gap-1">
              <span className="text-xs font-semibold text-gray-500">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => handleRangeChange(startDate, e.target.value)}
                className="border border-gray-300 rounded px-1.5 py-0.5 text-xs text-gray-800 bg-white focus:ring-1 focus:ring-navy outline-none cursor-pointer"
                title="End date"
              />
            </div>
          </div>

          {/* Quick presets */}
          <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={handleToday}
              className={`px-2 py-1 rounded transition-all cursor-pointer ${
                isTodaySelected ? "bg-white text-navy shadow-2xs font-bold" : "text-gray-600 hover:text-navy"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleYesterday}
              className={`px-2 py-1 rounded transition-all cursor-pointer ${
                isYesterdaySelected ? "bg-white text-navy shadow-2xs font-bold" : "text-gray-600 hover:text-navy"
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={handleThisWeek}
              className={`px-2 py-1 rounded transition-all cursor-pointer ${
                isThisWeekSelected ? "bg-white text-navy shadow-2xs font-bold" : "text-gray-600 hover:text-navy"
              }`}
            >
              This Week
            </button>
            <button
              type="button"
              onClick={handleThisMonth}
              className={`px-2 py-1 rounded transition-all cursor-pointer ${
                isThisMonthSelected ? "bg-white text-navy shadow-2xs font-bold" : "text-gray-600 hover:text-navy"
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={handleAllTime}
              className={`px-2 py-1 rounded transition-all cursor-pointer ${
                isAllTimeSelected ? "bg-white text-blue-600 shadow-2xs font-bold" : "text-blue-600 hover:underline"
              }`}
            >
              All Time
            </button>
          </div>
        </div>
      </div>

      {/* Top 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {/* Card 1: Appels Confirmation Présence (Ayoub Gsaib) */}
        <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/70 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-600">Appels Confirmation (Ayoub)</span>
              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                📞 {ayoubCallsCount} appel{ayoubCallsCount > 1 ? "s" : ""}
              </span>
            </div>
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-2xl font-black text-slate-900">{ayoubCallsCount}</span>
              <span className="text-xs text-slate-500 font-semibold">
                appels passés ({presenceConfirmedCount} / {totalInTraining} session)
              </span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2">
              <div
                className="h-2 rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${Math.min(presenceConfirmedPct, 100)}%` }}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {ayoubCallsCount} confirmation(s) enregistrée(s) par Ayoub ({presenceConfirmedCount} sur {totalInTraining} confirmés session)
          </p>
        </div>

        {/* Card 2: Présents en Formation */}
        <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/70 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-600">Présents en Session</span>
              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                👥 {attendanceRate}%
              </span>
            </div>
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-2xl font-black text-navy">{attendedCount}</span>
              <span className="text-xs text-slate-400 font-semibold">/ {totalInTraining} convoqués</span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2">
              <div
                className="h-2 rounded-full bg-blue-500 transition-all duration-500"
                style={{ width: `${Math.min(Number(attendanceRate), 100)}%` }}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {attendedCount} candidats ont assisté à la formation
          </p>
        </div>

        {/* Card 3: New Drivers / Preorders */}
        <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/70 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-600">Précommandes & Véhicules</span>
              <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                rawProgress >= 100
                  ? "bg-emerald-100 text-emerald-800"
                  : rawProgress >= 50
                  ? "bg-blue-100 text-blue-800"
                  : "bg-amber-100 text-amber-800"
              }`}>
                🎯 {rawProgress.toFixed(0)}% obj.
              </span>
            </div>
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-2xl font-black text-emerald-700 font-mono">{totalConverted}</span>
              <span className="text-xs text-slate-400 font-semibold">{periodTargetLabel}</span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2">
              <div
                className={`h-2 rounded-full transition-all duration-500 ${
                  rawProgress >= 100 ? 'bg-emerald-500' : rawProgress >= 50 ? 'bg-blue-500' : 'bg-amber-500'
                }`}
                style={{ width: `${progressWidth}%` }}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {periodDescription}
          </p>
        </div>

        {/* Card 4: Conversion Rate per Convoqués (dynamic % Target) & Preorder-Assign / Présents (dynamic % Target) */}
        <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/70 flex flex-col justify-between">
          {/* Top Metric: Tx Conversion / Convoqués */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-600">Tx Conversion / Convoqués</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                Number(conversionRate) >= activePreorderOfScheduledRate ? "bg-emerald-100 text-emerald-800 font-black" : "bg-purple-100 text-purple-800"
              }`}>
                Cible &ge; {activePreorderOfScheduledRate}%
              </span>
            </div>
            <div className="flex items-baseline gap-2 mb-1.5">
              <span className={`text-xl font-black ${
                Number(conversionRate) >= activePreorderOfScheduledRate ? "text-emerald-700" : "text-purple-700"
              }`}>{conversionRate}%</span>
              <span className="text-[11px] text-slate-500 font-semibold">
                ({totalConverted} / {totalInTraining} convoqués)
              </span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-1.5">
              <div
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  Number(conversionRate) >= activePreorderOfScheduledRate ? 'bg-emerald-500' : 'bg-purple-500'
                }`}
                style={{ width: `${Math.min(100, (Number(conversionRate) / Math.max(0.1, activePreorderOfScheduledRate)) * 100)}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              {totalConverted} signés sur {totalInTraining} convoqués
            </p>
          </div>

          {/* Bottom Metric: % Preorder-Assign / Présents */}
          <div className="pt-2.5 mt-2.5 border-t border-slate-200/80">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-600">% Preorder-Assign / Présents</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                Number(conversionPerAttendedRate) >= activePreorderOfAttendedRate ? "bg-emerald-100 text-emerald-800 font-black" : "bg-indigo-100 text-indigo-800"
              }`}>
                Cible &ge; {activePreorderOfAttendedRate}%
              </span>
            </div>
            <div className="flex items-baseline gap-2 mb-1.5">
              <span className={`text-xl font-black ${
                Number(conversionPerAttendedRate) >= activePreorderOfAttendedRate ? "text-emerald-700" : "text-indigo-700"
              }`}>{conversionPerAttendedRate}%</span>
              <span className="text-[11px] text-slate-500 font-semibold">
                ({totalConverted} / {attendedCount} présents)
              </span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-1.5">
              <div
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  Number(conversionPerAttendedRate) >= activePreorderOfAttendedRate ? 'bg-emerald-500' : 'bg-indigo-500'
                }`}
                style={{ width: `${Math.min(100, (Number(conversionPerAttendedRate) / Math.max(0.1, activePreorderOfAttendedRate)) * 100)}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              {totalConverted} signés sur {attendedCount} présents
            </p>
          </div>
        </div>
      </div>

      {/* Status Breakdown Section */}
      <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/70">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Répartition par Statut Formation
          </span>
          <span className="text-[10px] text-amber-700 font-semibold flex items-center gap-1">
            ✨ Cliquez sur un statut pour afficher sa colonne en 2ᵉ position
          </span>
        </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSelectStatus?.('Scheduled')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-blue-100 text-blue-700 hover:bg-blue-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Scheduled' in 2nd column position"
            >
              <span>Scheduled:</span>
              <span className="font-bold">{statusCounts['Scheduled'] || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('Attended')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-green-100 text-green-700 hover:bg-green-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Attended' in 2nd column position"
            >
              <span>Attended:</span>
              <span className="font-bold">{statusCounts['Attended'] || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('Attended and not interested')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-red-100 text-red-700 hover:bg-red-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Not Interested' in 2nd column position"
            >
              <span>Not Interested:</span>
              <span className="font-bold">{statusCounts['Attended and not interested'] || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('Pending')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-orange-100 text-orange-700 hover:bg-orange-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Pending' in 2nd column position"
            >
              <span>Pending:</span>
              <span className="font-bold">{statusCounts['Pending'] || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('Refused the offer')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-red-100 text-red-700 hover:bg-red-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Refused' in 2nd column position"
            >
              <span>Refused:</span>
              <span className="font-bold">{statusCounts['Refused the offer'] || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('Assign vehicle')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Assign Vehicle' in 2nd column position"
            >
              <span>Assign Vehicle:</span>
              <span className="font-bold">
                {(statusCounts['Assign vehicle'] || 0) + (statusCounts['Accept offer'] || 0) + (statusCounts['VEHICLE_ASSIGNMENT'] || 0)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('Not attended')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-gray-200 text-gray-700 hover:bg-gray-300 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Not Attended' in 2nd column position"
            >
              <span>Not Attended:</span>
              <span className="font-bold">{statusCounts['Not attended'] || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('No response')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-yellow-100 text-yellow-700 hover:bg-yellow-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'No Response' in 2nd column position"
            >
              <span>No Response:</span>
              <span className="font-bold">{statusCounts['No response'] || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStatus?.('Preorder')}
              className="text-xs font-semibold px-2.5 py-1.5 bg-purple-100 text-purple-700 hover:bg-purple-200 hover:shadow-sm transition-all rounded-lg cursor-pointer flex items-center gap-1.5"
              title="Click to place 'Preorder' in 2nd column position"
            >
              <span>Preorder:</span>
              <span className="font-bold">{statusCounts['Preorder'] || 0}</span>
            </button>
          </div>
        </div>
      </div>
  );
}

export default React.memo(TrainingScorecardComponent);
