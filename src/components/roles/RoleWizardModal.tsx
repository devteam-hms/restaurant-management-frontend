import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Input } from '@/components/common/Input';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import {
  buildPermissionLookup,
  partitionRmsWorkAreas,
  toFriendlyPermissionText,
  toFriendlyWorkAreaTitle,
} from '@/lib/rolePermissions';
import { FeatureGroup, RolePermission } from '@/types/role';

const ROLE_NAME_SUGGESTIONS = [
  {
    name: 'Kitchen Supervisor',
    description: 'Manages kitchen orders, dish preparation, and menu updates.',
  },
  {
    name: 'Billing Manager',
    description: 'Handles guest bills, discounts, and daily payment settlements.',
  },
  {
    name: 'Branch Manager',
    description: 'Oversees branch operations, staff schedules, and guest service.',
  },
  {
    name: 'Cashier',
    description: 'Generates guest bills and records completed payments.',
  },
  {
    name: 'Waiter',
    description: 'Takes dining orders and views daily menu availability.',
  },
];

interface RoleWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  isLoadingRole?: boolean;
  isSubmitting: boolean;
  error: string | null;
  features: FeatureGroup[];
  featuresLoading: boolean;
  featuresError: string | null;
  onRetryFeatures: () => void;
  initialName: string;
  initialDescription: string;
  initialPermissions: string[];
  rolePermissionDetails?: RolePermission[];
  selectedLocationLabel?: string;
  onSubmit: (values: {
    name: string;
    description: string;
    permissions: string[];
  }) => Promise<void>;
}

export const RoleWizardModal: React.FC<RoleWizardModalProps> = ({
  isOpen,
  onClose,
  mode,
  isLoadingRole = false,
  isSubmitting,
  error,
  features,
  featuresLoading,
  featuresError,
  onRetryFeatures,
  initialName,
  initialDescription,
  initialPermissions,
  rolePermissionDetails = [],
  selectedLocationLabel,
  onSubmit,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [accessSearch, setAccessSearch] = useState('');
  const [expandedAreas, setExpandedAreas] = useState<Record<string, boolean>>({});
  const [showOtherAreas, setShowOtherAreas] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  // Reset wizard state whenever modal opens or target edit role finishes loading
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setName(initialName);
    setDescription(initialDescription);
    setSelectedPermissions(initialPermissions);
    setAccessSearch('');
    setStepError(null);
    setShowOtherAreas(false);
  }, [isOpen, initialName, initialDescription, initialPermissions]);

  // Expand primary work areas cleanly when catalog loads
  useEffect(() => {
    if (features.length === 0) return;
    setExpandedAreas((prev) => {
      const next = { ...prev };
      features.forEach((f, idx) => {
        if (next[f.featureKey] === undefined) {
          next[f.featureKey] = idx < 4;
        }
      });
      return next;
    });
  }, [features]);

  const permissionLookup = useMemo(
    () => buildPermissionLookup(features, rolePermissionDetails),
    [features, rolePermissionDetails]
  );

  const { primaryFeatures, otherFeatures } = useMemo(
    () => partitionRmsWorkAreas(features),
    [features]
  );

  const filterFeatures = (list: FeatureGroup[]): FeatureGroup[] => {
    const q = accessSearch.trim().toLowerCase();
    if (!q) return list;

    return list
      .map((feature) => {
        const areaTitle = toFriendlyWorkAreaTitle(
          feature.featureDisplayName,
          feature.featureKey
        ).toLowerCase();
        if (areaTitle.includes(q)) return feature;

        return {
          ...feature,
          permissions: (feature.permissions || []).filter((p) => {
            const friendly = toFriendlyPermissionText(p.description, p.id).toLowerCase();
            return friendly.includes(q) || (p.description || '').toLowerCase().includes(q);
          }),
        };
      })
      .filter((feature) => feature.permissions.length > 0);
  };

  const visiblePrimaryFeatures = useMemo(
    () => filterFeatures(primaryFeatures),
    [primaryFeatures, accessSearch]
  );

  const visibleOtherFeatures = useMemo(
    () => filterFeatures(otherFeatures),
    [otherFeatures, accessSearch]
  );

  const togglePermission = (permissionId: string) => {
    setStepError(null);
    setSelectedPermissions((prev) =>
      prev.includes(permissionId)
        ? prev.filter((id) => id !== permissionId)
        : [...prev, permissionId]
    );
  };

  const toggleAreaSelectAll = (feature: FeatureGroup) => {
    setStepError(null);
    const areaIds = (feature.permissions || []).map((p) => p.id);
    if (areaIds.length === 0) return;

    const allSelected = areaIds.every((id) => selectedPermissions.includes(id));
    if (allSelected) {
      const idSet = new Set(areaIds);
      setSelectedPermissions((prev) => prev.filter((id) => !idSet.has(id)));
    } else {
      setSelectedPermissions((prev) => {
        const merged = new Set(prev);
        areaIds.forEach((id) => merged.add(id));
        return Array.from(merged);
      });
    }
  };

  const toggleAreaExpanded = (featureKey: string) => {
    setExpandedAreas((prev) => ({
      ...prev,
      [featureKey]: !prev[featureKey],
    }));
  };

  const groupedReviewItems = useMemo(() => {
    const groups = new Map<string, string[]>();
    selectedPermissions.forEach((permId) => {
      const meta = permissionLookup.get(permId);
      const areaTitle = toFriendlyWorkAreaTitle(meta?.featureDisplayName, meta?.featureKey);
      const friendlyText = toFriendlyPermissionText(meta?.description, permId);
      const existing = groups.get(areaTitle) || [];
      existing.push(friendlyText);
      groups.set(areaTitle, existing);
    });
    return Array.from(groups.entries());
  }, [selectedPermissions, permissionLookup]);

  const handleNextFromStep1 = () => {
    if (!name.trim()) {
      setStepError('Please enter a name for this job role before continuing.');
      return;
    }
    setStepError(null);
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    if (selectedPermissions.length === 0) {
      setStepError('Please choose at least one access option so this employee can get started.');
      return;
    }
    setStepError(null);
    setStep(3);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setStep(1);
      setStepError('Please enter a job role name.');
      return;
    }
    if (selectedPermissions.length === 0) {
      setStep(2);
      setStepError('Please select at least one access option.');
      return;
    }
    setStepError(null);
    await onSubmit({
      name: name.trim(),
      description: description.trim(),
      permissions: selectedPermissions,
    });
  };

  const renderWorkAreaCard = (feature: FeatureGroup) => {
    const permissions = feature.permissions || [];
    const selectedInArea = permissions.filter((p) => selectedPermissions.includes(p.id)).length;
    const allSelected = permissions.length > 0 && selectedInArea === permissions.length;
    const isExpanded = accessSearch.trim().length > 0 || !!expandedAreas[feature.featureKey];
    const areaTitle = toFriendlyWorkAreaTitle(feature.featureDisplayName, feature.featureKey);

    return (
      <div
        key={feature.featureKey}
        className="rounded-xl border border-border bg-surface-secondary/40 overflow-hidden"
      >
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-surface-secondary/70 border-b border-border/60">
          <button
            type="button"
            onClick={() => toggleAreaExpanded(feature.featureKey)}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1"
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-primary shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            )}
            <span className="text-sm font-medium text-foreground truncate">{areaTitle}</span>
            <Badge
              variant={selectedInArea > 0 ? 'gold' : 'default'}
              size="sm"
              className="text-[10px]"
            >
              {selectedInArea} of {permissions.length} selected
            </Badge>
          </button>

          <Button
            type="button"
            variant={allSelected ? 'outline' : 'ghost'}
            size="sm"
            onClick={() => toggleAreaSelectAll(feature)}
            disabled={permissions.length === 0}
            className="text-xs h-7 px-2.5"
          >
            {allSelected ? 'Deselect All' : 'Select All'}
          </Button>
        </div>

        {isExpanded && (
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {permissions.map((perm) => {
              const checked = selectedPermissions.includes(perm.id);
              const friendlyLabel = toFriendlyPermissionText(perm.description, perm.id);

              return (
                <button
                  key={perm.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => togglePermission(perm.id)}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all ${
                    checked
                      ? 'bg-primary/10 border-primary/50 text-foreground shadow-sm'
                      : 'bg-surface border-border hover:border-border-hover text-foreground'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                      checked
                        ? 'bg-primary border-primary text-primary-foreground'
                        : 'border-border-hover bg-surface-secondary'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span className="text-xs font-medium leading-snug">{friendlyLabel}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'create' ? 'Create New Job Role' : 'Update Job Role'}
      subtitle={
        mode === 'create'
          ? 'Set up a clear role for your staff and choose exactly what they can access.'
          : 'Update this job role name, summary, or employee access.'
      }
      maxWidth="lg"
    >
      {isLoadingRole ? (
        <div className="space-y-4 py-4">
          <LoadingSkeleton className="h-10 w-full" />
          <LoadingSkeleton className="h-20 w-full" />
          <LoadingSkeleton className="h-36 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Guided 3-step indicator */}
          <div className="grid grid-cols-3 gap-2 p-1.5 rounded-xl bg-surface-secondary border border-border">
            {[
              { num: 1 as const, label: '1. Role Details' },
              { num: 2 as const, label: '2. Choose Access' },
              { num: 3 as const, label: '3. Review & Save' },
            ].map((item) => {
              const isCurrent = step === item.num;
              const isCompleted = step > item.num;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => {
                    if (item.num < step) {
                      setStepError(null);
                      setStep(item.num);
                    } else if (item.num === 2 && step === 1) {
                      handleNextFromStep1();
                    } else if (item.num === 3 && step === 2) {
                      handleNextFromStep2();
                    }
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : isCompleted
                        ? 'bg-success/15 text-success'
                        : 'text-muted hover:text-foreground'
                  }`}
                >
                  {isCompleted && <Check className="w-3.5 h-3.5" />}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {(error || stepError) && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{stepError || error}</span>
            </div>
          )}

          {/* STEP 1: Basic Role Information */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h4 className="font-serif text-lg text-foreground">
                  What would you like to call this role?
                </h4>
                <p className="text-xs text-muted">
                  Give this job role a clear title your team will recognize, or pick a common starter role below.
                </p>
              </div>

              {mode === 'create' && (
                <div className="space-y-2">
                  <span className="text-[11px] uppercase tracking-wider text-muted font-medium flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    Common Restaurant Roles
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ROLE_NAME_SUGGESTIONS.map((preset) => {
                      const active =
                        name.trim().toLowerCase() === preset.name.toLowerCase();
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setName(preset.name);
                            if (!description.trim()) {
                              setDescription(preset.description);
                            }
                            setStepError(null);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
                            active
                              ? 'bg-primary/15 border-primary text-primary font-medium'
                              : 'bg-surface-secondary border-border text-muted hover:text-foreground hover:border-primary/40'
                          }`}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <Input
                  label="Role Name *"
                  placeholder="e.g., Kitchen Supervisor, Billing Manager, Cashier"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setStepError(null);
                  }}
                />

                <div>
                  <label className="text-[11px] uppercase tracking-wider text-muted font-medium block mb-1.5">
                    Short Description
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Briefly describe what this team member is responsible for..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface-secondary border border-border rounded-xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60 transition-colors resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleNextFromStep1}
                  className="gap-1.5"
                >
                  <span>Next: Choose Access</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: Choose What This Employee Can Do */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-serif text-lg text-foreground">
                    Choose what <span className="text-primary">{name.trim() || 'this employee'}</span> can do
                  </h4>
                  <p className="text-xs text-muted">
                    Open a work area below and check the tasks allowed for this job role.
                  </p>
                </div>
                <span data-testid="selected-permissions-counter">
                  <Badge variant="gold" size="sm" className="shrink-0 self-start sm:self-center">
                    {selectedPermissions.length} selected
                  </Badge>
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search work areas or access options..."
                  value={accessSearch}
                  onChange={(e) => setAccessSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-surface-secondary border border-border rounded-xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60"
                />
              </div>

              {featuresLoading ? (
                <div className="space-y-3 py-2">
                  <LoadingSkeleton className="h-16 w-full" />
                  <LoadingSkeleton className="h-16 w-full" />
                  <LoadingSkeleton className="h-16 w-full" />
                </div>
              ) : featuresError ? (
                <div className="p-6 rounded-xl border border-danger/30 bg-danger/5 text-center space-y-3">
                  <p className="text-xs text-danger">{featuresError}</p>
                  <Button type="button" variant="outline" size="sm" onClick={onRetryFeatures}>
                    Try Loading Access Options Again
                  </Button>
                </div>
              ) : visiblePrimaryFeatures.length === 0 && visibleOtherFeatures.length === 0 ? (
                <div className="p-6 rounded-xl border border-border bg-surface-secondary/30 text-center space-y-2">
                  <Layers className="w-6 h-6 text-muted mx-auto" />
                  <p className="text-xs text-muted">
                    {accessSearch
                      ? 'No access options matched your search.'
                      : 'No work areas are available right now.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {visiblePrimaryFeatures.map(renderWorkAreaCard)}

                  {visibleOtherFeatures.length > 0 && (
                    <div className="pt-2 border-t border-border/70 space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowOtherAreas((prev) => !prev)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-surface-secondary/50 text-xs text-muted hover:text-foreground transition-colors"
                      >
                        <span>
                          Additional Platform Access ({visibleOtherFeatures.length} work areas)
                        </span>
                        {showOtherAreas ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>

                      {(showOtherAreas || accessSearch.trim().length > 0) && (
                        <div className="space-y-3">
                          {visibleOtherFeatures.map(renderWorkAreaCard)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStepError(null);
                    setStep(1);
                  }}
                  className="gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </Button>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleNextFromStep2}
                  disabled={featuresLoading}
                  className="gap-1.5"
                >
                  <span>Next: Review Role</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: Review & Save */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-surface-secondary/50 border border-border space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-muted font-medium block">
                      Job Role Summary
                    </span>
                    <h4 className="font-serif text-xl text-foreground">{name.trim()}</h4>
                  </div>
                  <Badge variant="success" size="sm">
                    {selectedPermissions.length} access option{selectedPermissions.length === 1 ? '' : 's'}
                  </Badge>
                </div>

                <p className="text-xs text-muted leading-relaxed">
                  {description.trim() || 'No description provided for this role.'}
                </p>

                {selectedLocationLabel && (
                  <p className="text-[11px] text-muted pt-1 border-t border-border/60">
                    Active restaurant context: <strong className="text-foreground">{selectedLocationLabel}</strong>. Saved job roles become available when assigning employees across your team.
                  </p>
                )}
              </div>

              <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                <h5 className="text-xs font-medium text-foreground uppercase tracking-wider">
                  Included Employee Access
                </h5>

                {groupedReviewItems.map(([areaTitle, items]) => (
                  <div
                    key={areaTitle}
                    className="p-3.5 rounded-xl bg-surface-secondary/30 border border-border space-y-2"
                  >
                    <p className="text-xs font-medium text-foreground">{areaTitle}</p>
                    <ul className="space-y-1.5">
                      {items.map((itemText, idx) => (
                        <li key={`${areaTitle}-${idx}`} className="flex items-center gap-2 text-xs text-muted">
                          <Check className="w-3.5 h-3.5 text-success shrink-0" />
                          <span>{itemText}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStepError(null);
                    setStep(2);
                  }}
                  disabled={isSubmitting}
                  className="gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </Button>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSave}
                  disabled={isSubmitting}
                  className="gap-1.5 shadow-gold-glow"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'Saving...'
                      : mode === 'create'
                        ? 'Save Role'
                        : 'Save Role Changes'}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
