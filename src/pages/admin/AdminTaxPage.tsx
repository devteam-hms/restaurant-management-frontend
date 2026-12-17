import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit3,
  CheckCircle,
  ShieldCheck,
  History,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { TaxConfigItem } from '@/types/tax';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Input } from '@/components/common/Input';
import { CustomSelect } from '@/components/common/CustomSelect';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { formatDate } from '@/lib/utils';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  fetchTaxes,
  createTax,
  updateTax,
  activateTax,
  deleteTax,
} from '@/store/slices/taxSlice';
import { fetchBranches } from '@/store/slices/branchSlice';

export const AdminTaxPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { tenant } = useTenant();
  const { items: taxConfigs, activeTax, isLoading, isSaving } = useAppSelector((state) => state.taxes);
  const { items: branches } = useAppSelector((state) => state.branches);

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<TaxConfigItem | null>(null);
  const [name, setName] = useState('');
  const [percentage, setPercentage] = useState(5.0);
  const [description, setDescription] = useState('');
  const [branchId, setBranchId] = useState<string>('');
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [taxToActivate, setTaxToActivate] = useState<TaxConfigItem | null>(null);
  const [isActivating, setIsActivating] = useState(false);
  const [taxToDeactivate, setTaxToDeactivate] = useState<TaxConfigItem | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);

  const { success, error: toastError } = useToast();

  const loadTaxData = () => {
    dispatch(fetchTaxes())
      .unwrap()
      .catch((e: any) => {
        if (e?.name === 'ConditionError') return;
        toastError('Failed to load tax configurations', typeof e === 'string' ? e : e?.message || 'Error');
      });
    dispatch(fetchBranches({ limit: 100 })).catch(() => {});
  };

  useEffect(() => {
    loadTaxData();
  }, [dispatch, tenant?.tenant_id]);

  const openCreateModal = () => {
    setEditingTax(null);
    setName('GST - CGST (2.5%) & SGST (2.5%)');
    setPercentage(5.0);
    setDescription('Standard Goods and Services Tax (GST) applicable to restaurant dining.');
    setBranchId('');
    setReplaceExisting(true);
    setModalOpen(true);
  };

  const openEditModal = (tax: TaxConfigItem) => {
    setEditingTax(tax);
    setName(tax.name);
    setPercentage(tax.tax_percentage);
    setDescription(tax.description || '');
    setBranchId(tax.branch_id || '');
    setModalOpen(true);
  };

  const getScopeLabel = (tax: TaxConfigItem): string => {
    if (tax.branch_id) {
      const b = branches.find((item) => item.branch_id === tax.branch_id);
      return b ? `Branch: ${b.branch_name}` : `Branch: ${tax.branch_id}`;
    }
    if (tax.tenant_id) {
      return 'Tenant-Wide (All Branches)';
    }
    return 'Global Default';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTax) {
        await dispatch(
          updateTax({
            id: editingTax.id,
            payload: {
              name,
              tax_percentage: Number(percentage),
              description,
            },
          })
        ).unwrap();
        success('Tax Configuration Updated', `${name} set to ${percentage}%.`);
      } else {
        await dispatch(
          createTax({
            name,
            tax_percentage: Number(percentage),
            description,
            tenant_id: tenant?.tenant_id || undefined,
            branch_id: branchId || undefined,
            replace_existing: replaceExisting,
          })
        ).unwrap();
        success('Tax Configuration Created', `${name} (${percentage}%) is now active in MongoDB.`);
      }
      setModalOpen(false);
    } catch (e: any) {
      toastError('Failed to save tax configuration', typeof e === 'string' ? e : e?.message || 'Failed to save');
    }
  };

  const handleConfirmActivate = async () => {
    if (!taxToActivate) return;
    setIsActivating(true);
    try {
      const activated = await dispatch(activateTax(taxToActivate.id)).unwrap();
      success(
        'Tax Rate Activated',
        `${activated.name} is now the authoritative billing rate (${activated.tax_percentage}%).`
      );
      setTaxToActivate(null);
    } catch (e: any) {
      toastError('Activation Failed', typeof e === 'string' ? e : e?.message || 'Activation failed');
    } finally {
      setIsActivating(false);
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!taxToDeactivate) return;
    setIsDeactivating(true);
    try {
      await dispatch(deleteTax(taxToDeactivate.id)).unwrap();
      success('Tax Rule Deactivated', `${taxToDeactivate.name} has been archived.`);
      setTaxToDeactivate(null);
    } catch (e: any) {
      toastError('Deactivation Failed', typeof e === 'string' ? e : e?.message || 'Deactivation failed');
    } finally {
      setIsDeactivating(false);
    }
  };

    return (
      <div className="space-y-8">
        <AdminTopbar
          title="Tax Configuration"
          subtitle="Manage statutory hospitality VAT, municipal surcharges, and MongoDB tax rules"
          actions={
            <Button variant="primary" size="sm" onClick={openCreateModal} className="gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Create Tax Configuration</span>
            </Button>
          }
        />

        <div className="px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          {/* Active Tax Rule Feature Banner */}
          <div
            className={`p-8 rounded-2xl bg-surface shadow-luxury relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6 border ${
              !isLoading && !activeTax ? 'border-warning/60' : 'border-primary/50'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                {activeTax ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-success inline-block animate-ping" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-warning" />
                )}
                <span className="text-xs uppercase tracking-widest text-primary font-semibold">
                  {activeTax
                    ? 'Live Authoritative Backend Tax Rate'
                    : isLoading
                    ? 'Checking Backend Tax Rules...'
                    : 'No Active Tax Configuration Found'}
                </span>
              </div>
              <h2 className="font-serif text-3xl font-normal text-foreground">
                {activeTax
                  ? activeTax.name
                  : isLoading
                  ? 'Loading...'
                  : 'Tax Rate Not Configured'}
              </h2>
              <p className="text-xs text-muted max-w-xl">
                {activeTax
                  ? activeTax.description || `Active scope: ${getScopeLabel(activeTax)}`
                  : 'Please create an active tax configuration (e.g. 5% GST) before generating bills for your restaurant orders.'}
              </p>
            </div>

            <div className="flex items-center gap-6 self-start md:self-center">
              <div className="text-right">
                <span className="text-xs text-muted block">Effective Tax Percentage</span>
                <span className="font-mono text-4xl sm:text-5xl font-bold text-primary">
                  {isLoading ? '—' : activeTax ? `${activeTax.tax_percentage}%` : 'Unset'}
                </span>
              </div>
              {activeTax ? (
                <Button variant="outline" size="sm" onClick={() => openEditModal(activeTax)}>
                  <Edit3 className="w-4 h-4 mr-1" />
                  <span>Adjust</span>
                </Button>
              ) : (
                !isLoading && (
                  <Button variant="primary" size="sm" onClick={openCreateModal}>
                    <Plus className="w-4 h-4 mr-1" />
                    <span>Configure Tax</span>
                  </Button>
                )
              )}
            </div>
          </div>

          {/* Security & Strict Compliance Notice */}
          <div className="p-4 rounded-xl bg-surface-secondary border border-border/80 text-xs text-muted flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-medium text-foreground">
                Dynamic Statutory Compliance (Backend-Managed)
              </p>
              <p className="text-[11px] leading-relaxed">
                Tax percentages are stored in and fetched directly from MongoDB. Billing calculation automatically resolves branch overrides first, then tenant-wide rules, then global defaults.
              </p>
            </div>
          </div>

          {/* Tax Configurations & History Table */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              <h3 className="font-serif text-2xl font-normal text-foreground">
                Tax Configuration History & Archive
              </h3>
            </div>

            <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-luxury">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border/80 bg-surface-secondary/60 text-[11px] uppercase tracking-wider text-muted">
                      <th className="px-3.5 py-3 font-medium whitespace-nowrap">Configuration Name</th>
                      <th className="px-3.5 py-3 font-medium whitespace-nowrap">Scope</th>
                      <th className="px-3.5 py-3 font-medium whitespace-nowrap">Rate (%)</th>
                      <th className="px-3.5 py-3 font-medium whitespace-nowrap">Description</th>
                      <th className="px-3.5 py-3 font-medium whitespace-nowrap">Status</th>
                      <th className="px-3.5 py-3 font-medium whitespace-nowrap">Last Modified</th>
                      <th className="px-3.5 py-3 font-medium text-right whitespace-nowrap pr-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {isLoading ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-muted text-xs">
                          Loading tax configurations...
                        </td>
                      </tr>
                    ) : taxConfigs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-muted text-xs">
                          No tax configurations stored in MongoDB yet. Click "Create Tax Configuration" above to add an active rate.
                        </td>
                      </tr>
                    ) : (
                      taxConfigs.map((tax) => (
                        <tr key={tax.id} className="hover:bg-surface-secondary/40 transition-colors">
                          <td className="px-3.5 py-2.5 font-medium text-foreground text-xs whitespace-nowrap">
                            {tax.name}
                          </td>
                          <td className="px-3.5 py-2.5 text-xs text-muted whitespace-nowrap">
                            {getScopeLabel(tax)}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-xs font-bold text-primary whitespace-nowrap">
                            {tax.tax_percentage}%
                          </td>
                          <td className="px-3.5 py-2.5 text-xs text-muted max-w-sm truncate">
                            {tax.description || '—'}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            {tax.is_active ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-success/15 text-success border border-success/30">
                                <CheckCircle className="w-3 h-3" />
                                Active Rule
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface-secondary text-muted border border-border">
                                Archived
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-xs text-muted whitespace-nowrap">
                            {formatDate(tax.updated_at || tax.created_at)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right whitespace-nowrap pr-4">
                            <div className="flex items-center justify-end gap-1.5">
                              {tax.is_active && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="px-2 py-1 text-[11px] h-7"
                                    onClick={() => openEditModal(tax)}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="px-2 py-1 text-[11px] h-7 text-danger/80 hover:text-danger"
                                    onClick={() => setTaxToDeactivate(tax)}
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Deactivate</span>
                                  </Button>
                                </>
                              )}
                              {!tax.is_active && (
                                <Button
                                  variant="gold-outline"
                                  size="sm"
                                  className="px-2.5 py-1 text-[11px] h-7"
                                  onClick={() => setTaxToActivate(tax)}
                                >
                                  <span>Activate</span>
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Create / Edit Tax Modal */}
        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingTax ? 'Update Tax Configuration' : 'Create Tax Configuration'}
          subtitle="Manage statutory hospitality rate in MongoDB"
          maxWidth="md"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Tax Configuration Title"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. GST - CGST (2.5%) & SGST (2.5%)"
              required
            />

            <Input
              label="Tax Percentage (%)"
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={percentage}
              onChange={(e) => setPercentage(Number(e.target.value))}
              placeholder="5.0"
              required
            />

            {!editingTax && (
              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-wider font-medium text-muted">
                  Tax Scope (Tenant-Wide or Specific Branch)
                </label>
                <CustomSelect
                  value={branchId}
                  onChange={(val) => setBranchId(val)}
                  placeholder="Tenant-Wide (All Branches)"
                  options={[
                    { value: '', label: 'Tenant-Wide (All Branches)' },
                    ...branches.map((b) => ({
                      value: b.branch_id,
                      label: `Branch: ${b.branch_name}${b.city ? ` (${b.city})` : ''}`,
                    })),
                  ]}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-wider font-medium text-muted">
                Regulatory Description
              </label>
              <textarea
                className="w-full bg-surface-secondary text-foreground text-sm rounded-xl p-3 border border-border focus:border-primary focus:outline-none"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="State the jurisdiction or statutory GST rate applicable..."
              />
            </div>

            {!editingTax && (
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="rounded border-border text-primary"
                />
                <span>Replace any currently active rule in the selected scope</span>
              </label>
            )}

            <div className="pt-4 border-t border-border flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={isSaving}>
                {editingTax ? 'Save Changes' : 'Create Active Rule'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Tax Activation Confirmation */}
        <ConfirmDialog
          isOpen={!!taxToActivate}
          onClose={() => setTaxToActivate(null)}
          onConfirm={handleConfirmActivate}
          title="Activate Tax Configuration"
          description={`Are you sure you want to activate "${taxToActivate?.name}" (${taxToActivate?.tax_percentage}%) for ${taxToActivate ? getScopeLabel(taxToActivate) : 'this scope'}? Any existing active rule in the same scope will be archived.`}
          confirmText="Confirm & Activate"
          variant="primary"
          isLoading={isActivating}
        />

        {/* Tax Deactivation Confirmation */}
        <ConfirmDialog
          isOpen={!!taxToDeactivate}
          onClose={() => setTaxToDeactivate(null)}
          onConfirm={handleConfirmDeactivate}
          title="Deactivate Tax Configuration"
          description={`Are you sure you want to deactivate "${taxToDeactivate?.name}" (${taxToDeactivate?.tax_percentage}%)? New bills in this scope will fall back to tenant/global rules or require a new active tax rule.`}
          confirmText="Confirm Deactivation"
          variant="danger"
          isLoading={isDeactivating}
        />
      </div>
    );
  };

