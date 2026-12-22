import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  MessageSquare,
  Send,
  Calendar,
  Clock,
  Save,
  Sparkles,
  Users,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCw,
  History,
  Play,
} from 'lucide-react';
import { useTenant } from '@/context/TenantContext';
import { loyaltyService } from '@/services/loyalty.service';
import { restaurantService } from '@/services/restaurant.service';
import { RestaurantItem } from '@/types/restaurant';
import {
  LoyaltyReminderCohortGroup,
  LoyaltyReminderLogItem,
  LoyaltyReminderSettings,
} from '@/types/loyalty';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { toast } from '@/utils/toast';
import { extractErrorMessage } from '@/utils/apiError';

function computeAutoScheduleDays(count: number, expiryDays: number): number[] {
  const safeCount = Math.max(1, Math.min(10, count));
  const safeExpiry = Math.max(1, expiryDays);
  if (safeCount === 1) {
    return [Math.max(1, Math.min(safeExpiry, safeExpiry - 2))];
  }
  const horizon = Math.min(safeCount, safeExpiry) === safeExpiry ? safeExpiry : Math.max(safeCount, safeExpiry - 1);
  const result: number[] = [];
  for (let i = 1; i <= safeCount; i++) {
    let day = Math.round((i * horizon) / (safeCount + 1));
    day = Math.max(1, Math.min(horizon, day));
    while (result.includes(day) && day < safeExpiry) {
      day += 1;
    }
    if (!result.includes(day)) {
      result.push(day);
    }
  }
  let fallback = 1;
  while (result.length < safeCount && fallback <= safeExpiry) {
    if (!result.includes(fallback)) result.push(fallback);
    fallback += 1;
  }
  return result.sort((a, b) => a - b);
}

export const AdminLoyaltyRemindersPage: React.FC = () => {
  const { tenant, tenantId } = useTenant();
  const activeTenantId = tenant?.tenant_id || tenantId || undefined;

  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'cohorts' | 'logs'>('cohorts');

  // Schedule & Expiry Policy State
  const [settingsMeta, setSettingsMeta] = useState<LoyaltyReminderSettings | null>(null);
  const [whatsappEnabled, setWhatsappEnabled] = useState<boolean>(true);
  const [pointsExpiryDays, setPointsExpiryDays] = useState<number>(30);
  const [pointsExpiryDate, setPointsExpiryDate] = useState<string>('');
  const [reminderCount, setReminderCount] = useState<number>(3);
  const [reminderDays, setReminderDays] = useState<number[]>([7, 15, 25]);
  const [customTemplate, setCustomTemplate] = useState<string>('');
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);

  // Cohorts & Bulk Dispatch State
  const [cohorts, setCohorts] = useState<LoyaltyReminderCohortGroup[]>([]);
  const [totalCustomers, setTotalCustomers] = useState<number>(0);
  const [totalEligible, setTotalEligible] = useState<number>(0);
  const [filterDate, setFilterDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [respectLimit, setRespectLimit] = useState<boolean>(true);
  const [isLoadingCohorts, setIsLoadingCohorts] = useState<boolean>(false);
  const [sendingCohortDate, setSendingCohortDate] = useState<string | null>(null);
  const [isProcessingDue, setIsProcessingDue] = useState<boolean>(false);

  // Delivery Logs State
  const [logs, setLogs] = useState<LoyaltyReminderLogItem[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(false);

  useEffect(() => {
    if (!activeTenantId) return;
    restaurantService
      .getRestaurants({ tenant_id: activeTenantId, limit: 100 })
      .then((res) => setRestaurants(res.data || []))
      .catch(() => {});
  }, [activeTenantId]);

  const loadSettingsAndCohorts = useCallback(async () => {
    if (!activeTenantId) return;
    setIsLoadingCohorts(true);
    try {
      const res = await loyaltyService.getReminderCohorts({
        tenant_id: activeTenantId,
        restaurant_id: selectedRestaurantId || undefined,
        registration_date: filterDate || undefined,
        search: searchQuery.trim() || undefined,
      });
      setSettingsMeta(res.settings);
      setWhatsappEnabled(res.settings.whatsapp_reminders_enabled);
      setPointsExpiryDays(res.settings.points_expiry_days || 30);
      setPointsExpiryDate(res.settings.points_expiry_date || '');
      setReminderCount(res.settings.reminder_count || 3);
      setReminderDays(
        res.settings.reminder_days_after_registration?.length
          ? res.settings.reminder_days_after_registration
          : computeAutoScheduleDays(
              res.settings.reminder_count || 3,
              res.settings.points_expiry_days || 30
            )
      );
      setCustomTemplate(res.settings.reminder_message_template || '');
      setCohorts(res.cohorts || []);
      setTotalCustomers(res.total_customers || 0);
      setTotalEligible(res.total_eligible_whatsapp || 0);
    } catch (err: any) {
      toast.error('Failed to Load Cohorts', extractErrorMessage(err));
    } finally {
      setIsLoadingCohorts(false);
    }
  }, [activeTenantId, selectedRestaurantId, filterDate, searchQuery]);

  const loadLogs = useCallback(async () => {
    if (!activeTenantId) return;
    setIsLoadingLogs(true);
    try {
      const res = await loyaltyService.getReminderLogs({
        tenant_id: activeTenantId,
        restaurant_id: selectedRestaurantId || undefined,
        registration_date: filterDate || undefined,
        limit: 50,
      });
      setLogs(res.data || []);
    } catch (err: any) {
      toast.error('Failed to Load Logs', extractErrorMessage(err));
    } finally {
      setIsLoadingLogs(false);
    }
  }, [activeTenantId, selectedRestaurantId, filterDate]);

  useEffect(() => {
    loadSettingsAndCohorts();
  }, [loadSettingsAndCohorts]);

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs();
    }
  }, [activeTab, loadLogs]);

  const effectiveHorizonDays = useMemo(() => {
    if (pointsExpiryDate) {
      const diffMs = new Date(`${pointsExpiryDate}T23:59:59Z`).getTime() - Date.now();
      const diffDays = Math.max(1, Math.ceil(diffMs / 86_400_000));
      return pointsExpiryDays ? Math.min(pointsExpiryDays, diffDays) : diffDays;
    }
    return pointsExpiryDays || 30;
  }, [pointsExpiryDays, pointsExpiryDate]);

  const handleReminderCountChange = (nextCountRaw: number) => {
    const nextCount = Math.max(1, Math.min(10, Number(nextCountRaw) || 1));
    setReminderCount(nextCount);
    setReminderDays(computeAutoScheduleDays(nextCount, effectiveHorizonDays));
  };

  const handleExpiryDaysChange = (nextExpRaw: number) => {
    const nextExp = Math.max(1, Math.min(1825, Number(nextExpRaw) || 1));
    setPointsExpiryDays(nextExp);
    setReminderDays((prev) => {
      const allValid = prev.length === reminderCount && prev.every((d) => d >= 1 && d <= nextExp);
      return allValid ? prev : computeAutoScheduleDays(reminderCount, nextExp);
    });
  };

  const handleDaySlotChange = (index: number, value: number) => {
    setReminderDays((prev) => {
      const next = [...prev];
      next[index] = Math.max(1, Number(value) || 1);
      return next;
    });
  };

  const handleAutoSpace = () => {
    setReminderDays(computeAutoScheduleDays(reminderCount, effectiveHorizonDays));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenantId) return;

    const cleanedDays = Array.from(new Set(reminderDays.map((d) => Number(d)))).sort((a, b) => a - b);
    if (cleanedDays.length !== reminderCount) {
      toast.error(
        'Invalid Reminder Schedule',
        `Please provide ${reminderCount} distinct reminder day(s) after registration.`
      );
      return;
    }
    const invalidDay = cleanedDays.find((d) => d < 1 || d > effectiveHorizonDays);
    if (invalidDay !== undefined) {
      toast.error(
        'Schedule Exceeds Expiry',
        `Day ${invalidDay} exceeds the configured ${effectiveHorizonDays}-day expiry horizon.`
      );
      return;
    }

    setIsSavingSettings(true);
    try {
      const saved = await loyaltyService.upsertReminderSettings(
        {
          restaurant_id: selectedRestaurantId || null,
          whatsapp_reminders_enabled: whatsappEnabled,
          points_expiry_days: pointsExpiryDays,
          points_expiry_date: pointsExpiryDate || null,
          reminder_count: reminderCount,
          reminder_days_after_registration: cleanedDays,
          reminder_message_template: customTemplate.trim() || null,
        },
        activeTenantId
      );
      setSettingsMeta(saved);
      setReminderDays(saved.reminder_days_after_registration);
      toast.success(
        'Reminder Policy Saved',
        `${saved.reminder_count} WhatsApp reminder(s) configured at day(s) ${saved.reminder_days_after_registration.join(', ')} within ${saved.points_expiry_days} days expiry.`
      );
      loadSettingsAndCohorts();
    } catch (err: any) {
      toast.error('Save Failed', extractErrorMessage(err));
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSendBulkCohort = async (cohort: LoyaltyReminderCohortGroup) => {
    if (!activeTenantId) return;
    setSendingCohortDate(cohort.registration_date);
    try {
      const res = await loyaltyService.sendBulkWhatsappReminders(
        {
          registration_date: cohort.registration_date,
          restaurant_id: selectedRestaurantId || null,
          respect_limit: respectLimit,
        },
        activeTenantId
      );
      toast.success('Bulk WhatsApp Reminders Processed', res.message);
      await loadSettingsAndCohorts();
      if (activeTab === 'logs') await loadLogs();
    } catch (err: any) {
      toast.error('Bulk Send Failed', extractErrorMessage(err));
    } finally {
      setSendingCohortDate(null);
    }
  };

  const handleRunDueScheduled = async () => {
    if (!activeTenantId) return;
    setIsProcessingDue(true);
    try {
      const res = await loyaltyService.processDueWhatsappReminders({
        tenant_id: activeTenantId,
        restaurant_id: selectedRestaurantId || undefined,
      });
      toast.success(
        'Scheduled Reminders Checked',
        `Evaluated ${res.cohorts_triggered} due cohort(s): ${res.sent + res.dry_run} dispatched, ${res.skipped} skipped.`
      );
      await loadSettingsAndCohorts();
      if (activeTab === 'logs') await loadLogs();
    } catch (err: any) {
      toast.error('Run Failed', extractErrorMessage(err));
    } finally {
      setIsProcessingDue(false);
    }
  };

  const selectedRestaurantName =
    restaurants.find((r) => r.restaurant_id === selectedRestaurantId)?.restaurant_name ||
    tenant?.tenant_name ||
    'your restaurant';

  const previewSampleDate = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + (pointsExpiryDays || 30));
    return pointsExpiryDate || dt.toISOString().slice(0, 10);
  }, [pointsExpiryDays, pointsExpiryDate]);

  const previewMessage = useMemo(() => {
    const tpl = customTemplate.trim();
    if (tpl) {
      return tpl
        .replace(/\{\{name\}\}/g, 'Aarav Sharma')
        .replace(/\{\{points\}\}/g, '100')
        .replace(/\{\{value\}\}/g, `₹${Math.round(100 * (settingsMeta?.point_value_inr || 1))}`)
        .replace(/\{\{restaurant\}\}/g, selectedRestaurantName)
        .replace(/\{\{expiry_date\}\}/g, previewSampleDate);
    }
    return `Hi Aarav Sharma, you have 100 loyalty points (worth ₹${Math.round(
      100 * (settingsMeta?.point_value_inr || 1)
    )}) at ${selectedRestaurantName}! Redeem them on your next visit before ${previewSampleDate} so they don't expire.`;
  }, [customTemplate, previewSampleDate, selectedRestaurantName, settingsMeta?.point_value_inr]);

  return (
    <div className="space-y-8 pb-12">
      <AdminTopbar
        title="Loyalty WhatsApp Reminders"
        subtitle="Configure loyalty point expiry, schedule post-registration reminders, and send bulk WhatsApp alerts by registration date"
      />

      {/* Scope & Delivery Mode Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-luxury">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="text-xs uppercase tracking-wider font-medium text-muted shrink-0">
            Restaurant Scope:
          </label>
          <select
            value={selectedRestaurantId}
            onChange={(e) => setSelectedRestaurantId(e.target.value)}
            className="bg-surface-secondary text-foreground text-sm rounded-xl px-3.5 py-2 border border-border focus:border-primary focus:outline-none min-w-[240px]"
          >
            <option value="">All Restaurants (Tenant Default)</option>
            {restaurants.map((r) => (
              <option key={r.restaurant_id} value={r.restaurant_id}>
                {r.restaurant_name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
              settingsMeta?.whatsapp_live_configured
                ? 'bg-success/15 text-success border-success/30'
                : 'bg-warning/15 text-warning border-warning/30'
            }`}
          >
            {settingsMeta?.whatsapp_live_configured ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>WhatsApp Cloud API Connected</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Dry-Run Preview Mode (Add Meta API keys in backend .env for live send)</span>
              </>
            )}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRunDueScheduled}
            isLoading={isProcessingDue}
            className="gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Process Due Scheduled</span>
          </Button>
        </div>
      </div>

      {/* 1. EXPIRY & REMINDER SCHEDULE CONFIGURATION */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-border bg-surface p-7 shadow-luxury space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/80">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 text-primary shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-serif text-xl text-foreground font-normal">
                Expiry & Post-Registration Reminder Schedule
              </h3>
              <p className="text-xs text-muted">
                Reminder days automatically stay anchored inside the configured loyalty point expiry window
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer select-none px-3.5 py-2 rounded-xl bg-surface-secondary border border-border">
            <input
              type="checkbox"
              checked={whatsappEnabled}
              onChange={(e) => setWhatsappEnabled(e.target.checked)}
              className="rounded border-border text-primary focus:ring-primary"
            />
            <span>Enable Automated WhatsApp Reminders</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Points Expiry Validity (Days after registration)"
            type="number"
            min={1}
            max={1825}
            value={pointsExpiryDays}
            onChange={(e) => handleExpiryDaysChange(Number(e.target.value))}
            required
          />
          <Input
            label="Optional Campaign Expiry Date"
            type="date"
            value={pointsExpiryDate}
            onChange={(e) => setPointsExpiryDate(e.target.value)}
          />
          <Input
            label="How Many Times to Remind (1–10)"
            type="number"
            min={1}
            max={10}
            value={reminderCount}
            onChange={(e) => handleReminderCountChange(Number(e.target.value))}
            required
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs uppercase tracking-wider font-medium text-muted">
              Send Reminders After Registration (Days, max {effectiveHorizonDays} days before expiry)
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleAutoSpace}
              className="gap-1.5 text-primary"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Space Based on Expiry</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {Array.from({ length: reminderCount }).map((_, idx) => (
              <div key={idx} className="space-y-1">
                <span className="text-[11px] text-muted block">Reminder #{idx + 1} (Day)</span>
                <input
                  type="number"
                  min={1}
                  max={effectiveHorizonDays}
                  value={reminderDays[idx] ?? ''}
                  onChange={(e) => handleDaySlotChange(idx, Number(e.target.value))}
                  className="w-full bg-surface-secondary text-foreground text-sm rounded-xl px-3 py-2 border border-border focus:border-primary focus:outline-none"
                  required
                />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-wider font-medium text-muted">
              Custom WhatsApp Message Template (Optional)
            </label>
            <textarea
              rows={3}
              value={customTemplate}
              onChange={(e) => setCustomTemplate(e.target.value)}
              placeholder="Placeholders: {{name}}, {{points}}, {{value}}, {{restaurant}}, {{expiry_date}}"
              className="w-full bg-surface-secondary text-foreground text-xs rounded-xl px-3.5 py-2.5 border border-border focus:border-primary focus:outline-none resize-none"
            />
          </div>

          <div className="rounded-xl bg-surface-secondary/80 border border-border p-4 space-y-1.5">
            <span className="text-[11px] uppercase tracking-wider text-primary font-medium flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" />
              Live Customer Message Preview
            </span>
            <p className="text-xs text-foreground/90 leading-relaxed">{previewMessage}</p>
          </div>
        </div>

        <div className="pt-3 border-t border-border flex justify-end">
          <Button type="submit" variant="primary" size="md" isLoading={isSavingSettings} className="gap-2">
            <Save className="w-4 h-4" />
            <span>Save Expiry & Reminder Schedule</span>
          </Button>
        </div>
      </form>

      {/* 2. SAME-DAY REGISTERED COHORTS & BULK WHATSAPP SEND / LOGS */}
      <div className="rounded-2xl border border-border bg-surface p-7 shadow-luxury space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('cohorts')}
              className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors flex items-center gap-2 ${
                activeTab === 'cohorts'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Same-Day Registration Cohorts ({totalCustomers})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors flex items-center gap-2 ${
                activeTab === 'logs'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface-secondary text-muted hover:text-foreground border border-border'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>WhatsApp Delivery Logs</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-muted" />
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                aria-label="Filter by registration date"
                className="bg-surface-secondary text-foreground text-xs rounded-xl px-3 py-2 border border-border focus:border-primary focus:outline-none"
              />
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="text-xs text-primary hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {activeTab === 'cohorts' && (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search customer or phone..."
                    className="bg-surface-secondary text-foreground text-xs rounded-xl pl-8 pr-3 py-2 border border-border focus:border-primary focus:outline-none w-52"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={respectLimit}
                    onChange={(e) => setRespectLimit(e.target.checked)}
                    className="rounded border-border text-primary"
                  />
                  <span>Enforce max ({reminderCount}) limit</span>
                </label>
              </>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={activeTab === 'cohorts' ? loadSettingsAndCohorts : loadLogs}
              className="gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {activeTab === 'cohorts' ? (
          isLoadingCohorts ? (
            <div className="py-12 text-center text-xs text-muted">
              Loading registered customers with active loyalty balances...
            </div>
          ) : cohorts.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm text-foreground font-medium">
                No registered customers with active loyalty points found
              </p>
              <p className="text-xs text-muted">
                Customers who register and hold active loyalty points appear here grouped by registration date for bulk WhatsApp reminders.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="text-xs text-muted flex flex-wrap items-center gap-4">
                <span>
                  Total Date Cohorts: <strong className="text-foreground">{cohorts.length}</strong>
                </span>
                <span>
                  Customers with Active Points:{' '}
                  <strong className="text-foreground">{totalCustomers}</strong>
                </span>
                <span>
                  Ready for WhatsApp:{' '}
                  <strong className="text-primary">{totalEligible}</strong>
                </span>
              </div>

              {cohorts.map((cohort) => (
                <div
                  key={cohort.registration_date}
                  className="rounded-xl border border-border bg-surface-secondary/40 overflow-hidden"
                >
                  {/* Cohort Header */}
                  <div className="p-4 bg-surface-secondary/80 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="px-3 py-1 rounded-full bg-primary/15 text-primary border border-primary/30 text-xs font-mono font-semibold">
                        Registered: {cohort.registration_date}
                      </span>
                      <span className="text-xs text-foreground">
                        <strong>{cohort.customer_count}</strong> customer(s)
                      </span>
                      <span className="text-xs text-muted">•</span>
                      <span className="text-xs text-foreground">
                        <strong>{cohort.total_available_points}</strong> available pts
                      </span>
                      {cohort.expiry_date && (
                        <>
                          <span className="text-xs text-muted">•</span>
                          <span className="text-xs text-warning">
                            Expires: <strong>{cohort.expiry_date}</strong>
                          </span>
                        </>
                      )}
                      <span className="text-xs text-muted">•</span>
                      <span className="text-xs text-success">
                        {cohort.eligible_whatsapp_count} WhatsApp eligible
                      </span>
                    </div>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={sendingCohortDate === cohort.registration_date}
                      disabled={sendingCohortDate !== null || cohort.customer_count === 0}
                      onClick={() => handleSendBulkCohort(cohort)}
                      className="gap-1.5 shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        Send Bulk WhatsApp ({cohort.eligible_whatsapp_count})
                      </span>
                    </Button>
                  </div>

                  {/* Customers Table for this Registration Date */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-border/60 text-muted uppercase text-[10px] tracking-wider">
                          <th className="py-2.5 px-4 font-medium">Customer</th>
                          <th className="py-2.5 px-4 font-medium">WhatsApp / Phone</th>
                          <th className="py-2.5 px-4 font-medium">Active Points</th>
                          <th className="py-2.5 px-4 font-medium">Expiry Date</th>
                          <th className="py-2.5 px-4 font-medium">Reminders Sent</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {cohort.customers.map((c) => (
                          <tr key={c.customer_id} className="hover:bg-surface/40">
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-foreground">{c.full_name}</div>
                              <div className="text-[11px] text-muted">{c.email}</div>
                            </td>
                            <td className="py-2.5 px-4 font-mono text-foreground">
                              {c.phone || <span className="text-danger">No phone</span>}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-primary">
                              {c.available_balance} pts
                            </td>
                            <td className="py-2.5 px-4 text-muted">
                              {c.expiry_date || 'No expiry'}
                              {c.days_until_expiry !== null && c.days_until_expiry !== undefined && (
                                <span className="block text-[10px]">
                                  {c.is_expired
                                    ? 'Expired'
                                    : `${c.days_until_expiry} day(s) left`}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-foreground font-mono">
                              {c.reminders_sent_count} / {c.max_reminders}
                            </td>
                            <td className="py-2.5 px-4">
                              {c.eligible_for_whatsapp ? (
                                <span className="px-2 py-0.5 rounded-full bg-success/15 text-success border border-success/30 text-[10px] font-medium">
                                  Ready
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-warning/15 text-warning border border-warning/30 text-[10px] font-medium">
                                  {c.ineligibility_reason || 'Skipped'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : isLoadingLogs ? (
          <div className="py-12 text-center text-xs text-muted">
            Loading WhatsApp delivery logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted">
            No WhatsApp reminder logs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-muted uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-4 font-medium">Sent At</th>
                  <th className="py-2.5 px-4 font-medium">Customer</th>
                  <th className="py-2.5 px-4 font-medium">Cohort Date</th>
                  <th className="py-2.5 px-4 font-medium">Points / Expiry</th>
                  <th className="py-2.5 px-4 font-medium">Count / Mode</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Message Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-secondary/40">
                    <td className="py-2.5 px-4 text-muted whitespace-nowrap">
                      {new Date(log.sent_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-foreground">{log.customer_name}</div>
                      <div className="font-mono text-[11px] text-muted">{log.phone}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-foreground">{log.registration_date}</td>
                    <td className="py-2.5 px-4">
                      <span className="font-semibold text-primary">{log.points_balance} pts</span>
                      <span className="block text-[10px] text-muted">
                        Exp: {log.expiry_date || 'N/A'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-mono text-foreground">#{log.reminder_number}</span>
                      <span className="block text-[10px] text-muted">{log.trigger_mode}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                          log.status === 'SENT'
                            ? 'bg-success/15 text-success border-success/30'
                            : log.status === 'DRY_RUN'
                              ? 'bg-primary/15 text-primary border-primary/30'
                              : 'bg-danger/15 text-danger border-danger/30'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 max-w-xs text-[11px] text-muted truncate" title={log.message_preview || ''}>
                      {log.message_preview || log.error_message || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
