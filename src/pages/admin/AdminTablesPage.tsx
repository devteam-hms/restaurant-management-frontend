import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Plus,
  RotateCw,
  RotateCcw,
  Save,
  Trash2,
  Calendar,
  Clock,
  Users,
  CheckCircle2,
  Armchair,
  Move,
  RefreshCw,
  Eye,
  Receipt,
  Search,
  CreditCard,
  Printer,
} from 'lucide-react';
import { restaurantService } from '@/services/restaurant.service';
import { branchService } from '@/services/branch.service';
import { tableService } from '@/services/table.service';
import { RestaurantItem } from '@/types/restaurant';
import { BranchItem } from '@/types/branch';
import {
  TableBookingItem,
  TableBookingPaymentMethod,
  TableBookingPaymentStatus,
  TableBookingSource,
  TableBookingStatus,
  TableItem,
  TableSeatingType,
  TableShape,
} from '@/types/table';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Modal } from '@/components/common/Modal';
import { TableChairPicker, TableFloorShape } from '@/components/tables/TableFloorShape';
import { formatCurrency, formatDate } from '@/lib/utils';
import { toast } from '@/utils/toast';
import { extractErrorMessage } from '@/utils/apiError';

const DEFAULT_FLOORS = ['Main Floor', 'Patio'];

export const AdminTablesPage: React.FC = () => {
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('');
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');

  const [tables, setTables] = useState<TableItem[]>([]);
  const [bookings, setBookings] = useState<TableBookingItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSavingLayout, setIsSavingLayout] = useState<boolean>(false);
  const [layoutDirty, setLayoutDirty] = useState<boolean>(false);

  const [activeFloor, setActiveFloor] = useState<string>('Main Floor');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  // Add Table Controls
  const [newTableNumber, setNewTableNumber] = useState<string>('Table 1');
  const [newTableShape, setNewTableShape] = useState<TableShape>('square');
  const [newTableChairs, setNewTableChairs] = useState<number>(4);
  const [newTableAllowShared, setNewTableAllowShared] = useState<boolean>(false);
  const [customFloorInput, setCustomFloorInput] = useState<string>('');
  const [isAddingTable, setIsAddingTable] = useState<boolean>(false);

  // Booking Form State (mirrors Booking panel)
  const [bookingName, setBookingName] = useState<string>('');
  const [bookingPhone, setBookingPhone] = useState<string>('');
  const [bookingTimeSlot, setBookingTimeSlot] = useState<string>('19:00');
  const [bookingDuration, setBookingDuration] = useState<number>(2);
  const [bookingGuests, setBookingGuests] = useState<number>(2);
  const [bookingSeatingType, setBookingSeatingType] = useState<TableSeatingType>('EXCLUSIVE');
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [bookingSource, setBookingSource] = useState<TableBookingSource>('RESERVATION');
  const [bookingPaymentMethod, setBookingPaymentMethod] =
    useState<TableBookingPaymentMethod>('CASH');
  const [bookingPaymentStatus, setBookingPaymentStatus] =
    useState<TableBookingPaymentStatus>('PENDING');
  const [bookingAmount, setBookingAmount] = useState<number>(0);
  const [bookingNotes, setBookingNotes] = useState<string>('');
  const [isBookingSubmitting, setIsBookingSubmitting] = useState<boolean>(false);

  // Reservation Logs Filters & Receipt Modal State
  const [logSearch, setLogSearch] = useState<string>('');
  const [logDateFilter, setLogDateFilter] = useState<string>('');
  const [logStatusFilter, setLogStatusFilter] = useState<string>('ALL');
  const [logPaymentMethodFilter, setLogPaymentMethodFilter] = useState<string>('ALL');
  const [logPaymentStatusFilter, setLogPaymentStatusFilter] = useState<string>('ALL');
  const [selectedReceiptBooking, setSelectedReceiptBooking] =
    useState<TableBookingItem | null>(null);
  const [isUpdatingPayment, setIsUpdatingPayment] = useState<boolean>(false);

  // Drag state ref
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{
    tableId: string;
    startX: number;
    startY: number;
    origPosX: number;
    origPosY: number;
  } | null>(null);

  useEffect(() => {
    restaurantService
      .getRestaurants({ page: 1, limit: 100 })
      .then((res) => {
        const list = res.data || [];
        setRestaurants(list);
        if (list.length > 0) setSelectedRestaurantId(list[0].restaurant_id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedRestaurantId) {
      setBranches([]);
      setSelectedBranchId('');
      return;
    }
    branchService
      .getBranches({ restaurant_id: selectedRestaurantId, limit: 100 })
      .then((res) => {
        const list = res.data || [];
        setBranches(list);
        if (list.length > 0) {
          setSelectedBranchId(list[0].branch_id);
        } else {
          setSelectedBranchId('');
        }
      })
      .catch(() => {});
  }, [selectedRestaurantId]);

  const loadTablesAndBookings = useCallback(async () => {
    if (!selectedBranchId) {
      setTables([]);
      setBookings([]);
      return;
    }
    setIsLoading(true);
    try {
      const [tblList, bkList] = await Promise.all([
        tableService.getTables({
          branch_id: selectedBranchId,
          booking_date: selectedDate || undefined,
        }),
        tableService.getBookings({
          branch_id: selectedBranchId,
          booking_date: logDateFilter || undefined,
        }),
      ]);
      setTables(tblList);
      setBookings(bkList);
      setLayoutDirty(false);
      setNewTableNumber(`Table ${tblList.length + 1}`);
      if (tblList.length > 0) {
        setSelectedTableId((prev) =>
          prev && tblList.some((t) => t.id === prev) ? prev : tblList[0].id
        );
      } else {
        setSelectedTableId(null);
      }
    } catch (err: any) {
      toast.error('Failed to Load Tables', extractErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [selectedBranchId, selectedDate, logDateFilter]);

  useEffect(() => {
    loadTablesAndBookings();
  }, [loadTablesAndBookings]);

  const availableFloors = useMemo(() => {
    const dynamicFloors = tables.map((t) => t.floor_name).filter(Boolean);
    return Array.from(new Set([...DEFAULT_FLOORS, activeFloor, ...dynamicFloors]));
  }, [tables, activeFloor]);

  const floorTables = useMemo(
    () => tables.filter((t) => t.floor_name === activeFloor),
    [tables, activeFloor]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) || null,
    [tables, selectedTableId]
  );

  useEffect(() => {
    if (!selectedTable) {
      setSelectedSeats([]);
      return;
    }
    if (selectedTable.occupancy_status === 'PARTIAL') {
      setBookingSeatingType('SHARED');
      setBookingGuests((prev) =>
        Math.max(1, Math.min(selectedTable.available_seats || selectedTable.chairs, prev))
      );
    } else if (!selectedTable.allow_shared_seating) {
      setBookingSeatingType('EXCLUSIVE');
    }
  }, [selectedTable?.id, selectedTable?.occupancy_status, selectedTable?.allow_shared_seating]);

  useEffect(() => {
    if (!selectedTable || bookingSeatingType !== 'SHARED' || !selectedTable.allow_shared_seating) {
      setSelectedSeats([]);
      return;
    }
    const taken = new Set(selectedTable.occupied_seat_numbers || []);
    const free = Array.from({ length: selectedTable.chairs }, (_, i) => i + 1).filter(
      (s) => !taken.has(s)
    );
    const targetCount = Math.max(1, Math.min(free.length, Number(bookingGuests) || 1));
    setSelectedSeats((prev) => {
      const stillValid = prev.filter((s) => free.includes(s)).slice(0, targetCount);
      if (stillValid.length === targetCount) return stillValid;
      const missing = free.filter((s) => !stillValid.includes(s)).slice(0, targetCount - stillValid.length);
      return [...stillValid, ...missing].sort((a, b) => a - b);
    });
  }, [selectedTable, bookingGuests, bookingSeatingType]);

  const handleToggleAdminSeat = (seatNo: number) => {
    if (!selectedTable) return;
    const maxSeats = Math.max(1, Math.min(selectedTable.chairs, Number(bookingGuests) || 1));
    setSelectedSeats((prev) => {
      if (prev.includes(seatNo)) {
        return prev.filter((s) => s !== seatNo);
      }
      if (prev.length < maxSeats) {
        return [...prev, seatNo].sort((a, b) => a - b);
      }
      return [...prev.slice(1), seatNo].sort((a, b) => a - b);
    });
  };

  const selectedRestaurant = useMemo(
    () => restaurants.find((r) => r.restaurant_id === selectedRestaurantId) || null,
    [restaurants, selectedRestaurantId]
  );

  const selectedBranch = useMemo(
    () => branches.find((b) => b.branch_id === selectedBranchId) || null,
    [branches, selectedBranchId]
  );

  const filteredBookings = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return bookings.filter((bk) => {
      if (logStatusFilter !== 'ALL' && bk.status !== logStatusFilter) return false;
      if (logPaymentMethodFilter !== 'ALL' && bk.payment_method !== logPaymentMethodFilter)
        return false;
      if (logPaymentStatusFilter !== 'ALL' && bk.payment_status !== logPaymentStatusFilter)
        return false;
      if (q) {
        const hay = [
          bk.receipt_number || '',
          bk.id,
          bk.table_number,
          bk.floor_name,
          bk.booking_name,
          bk.customer_phone || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, logSearch, logStatusFilter, logPaymentMethodFilter, logPaymentStatusFilter]);

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchId) {
      toast.error('Select Branch', 'Please choose a restaurant branch first.');
      return;
    }
    setIsAddingTable(true);
    try {
      const idx = floorTables.length;
      const col = idx % 4;
      const row = Math.floor(idx / 4) % 3;
      const pos_x = Math.min(86, 18 + col * 22);
      const pos_y = Math.min(82, 22 + row * 28);

      const created = await tableService.createTable({
        branch_id: selectedBranchId,
        table_number: newTableNumber.trim() || `Table ${tables.length + 1}`,
        shape: newTableShape,
        chairs: Math.max(1, Math.min(24, Number(newTableChairs) || 4)),
        floor_name: activeFloor,
        pos_x,
        pos_y,
        rotation: 0,
        allow_shared_seating: newTableAllowShared,
      });
      setTables((prev) => [...prev, created]);
      setSelectedTableId(created.id);
      setNewTableNumber(`Table ${tables.length + 2}`);
      toast.success('Table Added', `${created.table_number} (${created.shape}, ${created.chairs} chairs) added to ${activeFloor}.`);
    } catch (err: any) {
      toast.error('Add Table Failed', extractErrorMessage(err));
    } finally {
      setIsAddingTable(false);
    }
  };

  // Dragging handlers on the interactive floor canvas
  const handlePointerDownTable = (e: React.PointerEvent, table: TableItem) => {
    e.stopPropagation();
    setSelectedTableId(table.id);
    if (!canvasRef.current) return;
    draggingRef.current = {
      tableId: table.id,
      startX: e.clientX,
      startY: e.clientY,
      origPosX: table.pos_x,
      origPosY: table.pos_y,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    const drag = draggingRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const deltaPctX = ((e.clientX - drag.startX) / rect.width) * 100;
    const deltaPctY = ((e.clientY - drag.startY) / rect.height) * 100;
    const nextX = Math.max(6, Math.min(94, Math.round((drag.origPosX + deltaPctX) * 10) / 10));
    const nextY = Math.max(8, Math.min(92, Math.round((drag.origPosY + deltaPctY) * 10) / 10));

    setTables((prev) =>
      prev.map((t) => (t.id === drag.tableId ? { ...t, pos_x: nextX, pos_y: nextY } : t))
    );
    setLayoutDirty(true);
  };

  const handleCanvasPointerUp = () => {
    draggingRef.current = null;
  };

  const updateSelectedTableLocal = (partial: Partial<TableItem>) => {
    if (!selectedTableId) return;
    setTables((prev) =>
      prev.map((t) => (t.id === selectedTableId ? { ...t, ...partial } : t))
    );
    setLayoutDirty(true);
  };

  const handleRotateSelected = (deltaDeg: number) => {
    if (!selectedTable) return;
    const nextRot = ((selectedTable.rotation + deltaDeg) % 360 + 360) % 360;
    updateSelectedTableLocal({ rotation: nextRot });
  };

  const handleSaveLayout = async () => {
    if (!selectedBranchId || tables.length === 0) return;
    setIsSavingLayout(true);
    try {
      const updated = await tableService.saveLayout(
        selectedBranchId,
        tables.map((t) => ({
          table_id: t.id,
          pos_x: t.pos_x,
          pos_y: t.pos_y,
          rotation: t.rotation,
          floor_name: t.floor_name,
        }))
      );
      if (selectedTable) {
        await tableService.updateTable(selectedTable.id, {
          shape: selectedTable.shape,
          chairs: selectedTable.chairs,
          table_number: selectedTable.table_number,
          allow_shared_seating: selectedTable.allow_shared_seating,
        });
      }
      setTables(updated);
      setLayoutDirty(false);
      toast.success('Floor Layout Saved', `Saved customized table arrangement for this branch.`);
      await loadTablesAndBookings();
    } catch (err: any) {
      toast.error('Save Layout Failed', extractErrorMessage(err));
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedTable) return;
    try {
      await tableService.deleteTable(selectedTable.id);
      setTables((prev) => prev.filter((t) => t.id !== selectedTable.id));
      setSelectedTableId(null);
      toast.success('Table Deleted', `${selectedTable.table_number} removed from floor plan.`);
    } catch (err: any) {
      toast.error('Delete Failed', extractErrorMessage(err));
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTable) {
      toast.error('No Table Selected', 'Click any table on the floor preview first.');
      return;
    }
    if (!bookingName.trim()) {
      toast.error('Booking Name Required', 'Please enter guest or booking name.');
      return;
    }
    const isSharedMode = Boolean(selectedTable.allow_shared_seating && bookingSeatingType === 'SHARED');
    const guestCount = Number(bookingGuests) || 2;
    if (isSharedMode && selectedSeats.length !== guestCount) {
      toast.error(
        'Select Exact Chairs',
        `Please select exactly ${guestCount} green chair(s) for ${guestCount} guest(s).`
      );
      return;
    }
    setIsBookingSubmitting(true);
    try {
      await tableService.bookTable(selectedTable.id, {
        booking_name: bookingName.trim(),
        customer_phone: bookingPhone.trim() || undefined,
        booking_date: selectedDate,
        time_slot: bookingTimeSlot,
        duration_hours: Number(bookingDuration) || 2,
        guests: guestCount,
        seating_type: isSharedMode ? 'SHARED' : 'EXCLUSIVE',
        seat_numbers: isSharedMode ? selectedSeats : undefined,
        booking_source: bookingSource,
        payment_method: bookingPaymentMethod,
        payment_status: bookingPaymentStatus,
        booking_amount: Math.max(0, Number(bookingAmount) || 0),
        notes: bookingNotes.trim() || undefined,
      });
      toast.success(
        'Table Booked',
        `${selectedTable.table_number} booked for ${bookingName.trim()} on ${selectedDate} (${bookingTimeSlot}).`
      );
      setBookingName('');
      setBookingPhone('');
      setBookingAmount(0);
      setBookingNotes('');
      await loadTablesAndBookings();
    } catch (err: any) {
      toast.error('Booking Failed', extractErrorMessage(err));
    } finally {
      setIsBookingSubmitting(false);
    }
  };

  const handleChangeBookingStatus = async (bookingId: string, status: TableBookingStatus) => {
    try {
      const updated = await tableService.updateBookingStatus(bookingId, status);
      if (selectedReceiptBooking?.id === bookingId) {
        setSelectedReceiptBooking(updated);
      }
      toast.success('Booking Updated', `Status changed to ${status}.`);
      await loadTablesAndBookings();
    } catch (err: any) {
      toast.error('Update Failed', extractErrorMessage(err));
    }
  };

  const handleUpdateBookingPayment = async (
    bookingId: string,
    updates: {
      payment_method?: TableBookingPaymentMethod;
      payment_status?: TableBookingPaymentStatus;
      booking_amount?: number;
    }
  ) => {
    setIsUpdatingPayment(true);
    try {
      const updated = await tableService.updateBookingPayment(bookingId, updates);
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
      if (selectedReceiptBooking?.id === bookingId) {
        setSelectedReceiptBooking(updated);
      }
      toast.success('Payment Updated', 'Reservation payment details updated.');
    } catch (err: any) {
      toast.error('Payment Update Failed', extractErrorMessage(err));
    } finally {
      setIsUpdatingPayment(false);
    }
  };

  const handleAddFloor = () => {
    const clean = customFloorInput.trim();
    if (!clean) return;
    setActiveFloor(clean);
    setCustomFloorInput('');
  };

  return (
    <div className="space-y-6 pb-12">
      <AdminTopbar
        title="Table Management"
        subtitle="Configure branch floor layouts, add round/square/rectangle tables, drag & rotate arrangements, and manage table bookings"
      />

      {/* Branch Scope & Date Controls */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-luxury flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
          <div className="space-y-1">
            <label className="block text-[11px] uppercase tracking-wider text-muted font-medium">
              Restaurant
            </label>
            <select
              value={selectedRestaurantId}
              onChange={(e) => setSelectedRestaurantId(e.target.value)}
              className="w-full bg-surface-secondary text-foreground text-sm rounded-xl px-3.5 py-2.5 border border-border focus:border-primary focus:outline-none"
            >
              {restaurants.map((r) => (
                <option key={r.restaurant_id} value={r.restaurant_id}>
                  {r.restaurant_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] uppercase tracking-wider text-muted font-medium">
              Branch
            </label>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="w-full bg-surface-secondary text-foreground text-sm rounded-xl px-3.5 py-2.5 border border-border focus:border-primary focus:outline-none"
            >
              {branches.length === 0 ? (
                <option value="">No branches available</option>
              ) : (
                branches.map((b) => (
                  <option key={b.branch_id} value={b.branch_id}>
                    {b.branch_name} ({b.city})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] uppercase tracking-wider text-muted font-medium">
              Reservation Date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-surface-secondary text-foreground text-sm rounded-xl px-3.5 py-2.5 border border-border focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Button type="button" variant="ghost" size="sm" onClick={loadTablesAndBookings} className="gap-1.5">
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            isLoading={isSavingLayout}
            disabled={!selectedBranchId || tables.length === 0}
            onClick={handleSaveLayout}
            className="gap-2 shadow-gold-glow"
          >
            <Save className="w-4 h-4" />
            <span>{layoutDirty ? 'Save Arrangement *' : 'Save Layout'}</span>
          </Button>
        </div>
      </div>

      {/* Add Table Form Bar */}
      <form
        onSubmit={handleAddTable}
        className="rounded-2xl border border-border bg-surface p-5 shadow-luxury space-y-4"
      >
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-medium text-primary">
          <Armchair className="w-4 h-4" />
          <span>Add New Table to {activeFloor}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <Input
            label="Table Name / Number"
            value={newTableNumber}
            onChange={(e) => setNewTableNumber(e.target.value)}
            placeholder="e.g. Table 1"
            required
          />

          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-wider font-medium text-muted">
              Type of Table
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['round', 'square', 'rectangle'] as TableShape[]).map((sh) => (
                <button
                  key={sh}
                  type="button"
                  onClick={() => setNewTableShape(sh)}
                  className={`py-2 px-2 rounded-xl text-xs font-medium capitalize border transition-all ${
                    newTableShape === sh
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                  }`}
                >
                  {sh}
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Number of Chairs"
            type="number"
            min={1}
            max={24}
            value={newTableChairs}
            onChange={(e) => setNewTableChairs(Number(e.target.value))}
            required
          />

          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-wider font-medium text-muted">
              Quick Seats
            </label>
            <div className="flex items-center gap-1.5">
              {[2, 4, 6, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNewTableChairs(n)}
                  className={`flex-1 py-2 rounded-xl text-xs font-mono border transition-all ${
                    newTableChairs === n
                      ? 'bg-primary/15 text-primary border-primary'
                      : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={isAddingTable}
            disabled={!selectedBranchId}
            className="gap-2 w-full"
          >
            <Plus className="w-4 h-4" />
            <span>Add Table</span>
          </Button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer select-none pt-1">
          <input
            type="checkbox"
            checked={newTableAllowShared}
            onChange={(e) => setNewTableAllowShared(e.target.checked)}
            className="rounded border-border accent-primary"
          />
          <span>
            Allow shared seat allocation on this table (e.g., if 2 walk-in guests take an 8-seater, remaining 6 chairs stay open for other parties)
          </span>
        </label>
      </form>

      {/* Main Split: Interactive Floor Plan Preview (Left 8 cols) + Inspector & Booking Panel (Right 4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Floor Canvas Preview */}
        <div className="xl:col-span-8 rounded-2xl border border-border bg-surface p-5 shadow-luxury space-y-4">
          {/* Floor Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {availableFloors.map((fl) => (
                <button
                  key={fl}
                  type="button"
                  onClick={() => setActiveFloor(fl)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    activeFloor === fl
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                  }`}
                >
                  {fl}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customFloorInput}
                onChange={(e) => setCustomFloorInput(e.target.value)}
                placeholder="New floor name..."
                className="bg-surface-secondary text-foreground text-xs rounded-xl px-3 py-1.5 border border-border w-36 focus:border-primary focus:outline-none"
              />
              <Button type="button" variant="outline" size="sm" onClick={handleAddFloor}>
                + Floor
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-primary" />
              Drag any table on the floor preview to position it, or select a table to rotate & save.
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Booked / Full
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Partial (Shared)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Available
              </span>
            </div>
          </div>

          {/* Interactive Drag & Drop Canvas */}
          <div
            ref={canvasRef}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerUp}
            className="relative w-full h-[540px] rounded-2xl border-2 border-border bg-surface-secondary/70 overflow-hidden select-none touch-none"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgb(var(--border) / 0.45) 1px, transparent 0)',
              backgroundSize: '28px 28px',
            }}
          >
            {/* Subtle Floor Architectural Accents (Kitchen / Entrance Reception like blueprint) */}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-surface/80 border border-border/70 text-[10px] uppercase tracking-wider text-muted pointer-events-none">
              {activeFloor} • {floorTables.length} Table(s)
            </div>

            {isLoading ? (
              <div className="h-full flex items-center justify-center text-xs text-muted">
                Loading branch floor plan...
              </div>
            ) : floorTables.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
                <Armchair className="w-10 h-10 text-primary/40" />
                <p className="text-sm font-medium text-foreground">
                  No tables placed on {activeFloor} yet
                </p>
                <p className="text-xs text-muted max-w-sm">
                  Choose a table shape (Round, Square, Rectangle) and number of chairs above, then click Add Table.
                </p>
              </div>
            ) : (
              floorTables.map((table) => (
                <div
                  key={table.id}
                  onPointerDown={(e) => handlePointerDownTable(e, table)}
                  style={{
                    position: 'absolute',
                    left: `${table.pos_x}%`,
                    top: `${table.pos_y}%`,
                    transform: 'translate(-50%, -50%)',
                    cursor: 'grab',
                    zIndex: selectedTableId === table.id ? 20 : 10,
                  }}
                >
                  <TableFloorShape
                    tableNumber={table.table_number}
                    shape={table.shape}
                    chairs={table.chairs}
                    rotation={table.rotation}
                    isBooked={table.is_booked}
                    occupiedSeats={table.occupied_seats}
                    occupiedSeatNumbers={table.occupied_seat_numbers}
                    selectedSeatNumbers={
                      selectedTableId === table.id &&
                      table.allow_shared_seating &&
                      bookingSeatingType === 'SHARED'
                        ? selectedSeats
                        : undefined
                    }
                    occupancyStatus={table.occupancy_status}
                    allowSharedSeating={table.allow_shared_seating}
                    isSelected={selectedTableId === table.id}
                    bookingLabel={table.active_booking?.booking_name}
                    bookingTime={table.active_booking?.time_slot}
                  />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Selected Table Controls + Create/Manage Booking */}
        <div className="xl:col-span-4 space-y-6">
          {/* Selected Table Rotate & Edit Box */}
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-luxury space-y-4">
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <h3 className="font-serif text-lg text-foreground">
                {selectedTable ? `Edit: ${selectedTable.table_number}` : 'Select a Table'}
              </h3>
              {selectedTable && (
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  className="p-1.5 rounded-lg text-danger hover:bg-danger/10 transition-colors"
                  title="Delete Table"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {selectedTable ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Table Label"
                    value={selectedTable.table_number}
                    onChange={(e) => updateSelectedTableLocal({ table_number: e.target.value })}
                  />
                  <Input
                    label="Chairs"
                    type="number"
                    min={1}
                    max={24}
                    value={selectedTable.chairs}
                    onChange={(e) =>
                      updateSelectedTableLocal({
                        chairs: Math.max(1, Math.min(24, Number(e.target.value) || 1)),
                      })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-muted font-medium">
                    Table Shape
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['round', 'square', 'rectangle'] as TableShape[]).map((sh) => (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => updateSelectedTableLocal({ shape: sh })}
                        className={`py-1.5 rounded-lg text-xs capitalize border ${
                          selectedTable.shape === sh
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-surface-secondary text-muted border-border'
                        }`}
                      >
                        {sh}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rotation Controls */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="uppercase tracking-wider text-muted text-[11px] font-medium">
                      Rotation Angle
                    </span>
                    <span className="font-mono text-primary font-semibold">
                      {Math.round(selectedTable.rotation)}°
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleRotateSelected(-15)}
                      className="gap-1 flex-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> -15°
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleRotateSelected(15)}
                      className="gap-1 flex-1"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> +15°
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleRotateSelected(90)}
                      className="flex-1"
                    >
                      +90°
                    </Button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={345}
                    step={5}
                    value={selectedTable.rotation}
                    onChange={(e) => updateSelectedTableLocal({ rotation: Number(e.target.value) })}
                    className="w-full accent-primary cursor-pointer"
                  />
                </div>

                {/* Shared Chair Mode Toggle */}
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-secondary border border-border text-xs cursor-pointer">
                  <span className="text-foreground font-medium">
                    Allow Shared Seating
                    <span className="block text-[10px] text-muted font-normal">
                      Lets walk-ins / shared guests use spare chairs
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedTable.allow_shared_seating)}
                    onChange={(e) =>
                      updateSelectedTableLocal({ allow_shared_seating: e.target.checked })
                    }
                    className="rounded border-border accent-primary w-4 h-4"
                  />
                </label>
              </div>
            ) : (
              <p className="text-xs text-muted">
                Click any table on the floor canvas to adjust its shape, chair count, rotation, or booking.
              </p>
            )}
          </div>

          {/* Booking Panel (top-right booking section style) */}
          <form
            onSubmit={handleCreateBooking}
            className="rounded-2xl border border-border bg-surface p-5 shadow-luxury space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <h3 className="font-serif text-lg text-foreground">
                {selectedTable ? `Book / Seat ${selectedTable.table_number}` : 'Table Booking'}
              </h3>
              {selectedTable && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                    selectedTable.occupancy_status === 'FULL' || selectedTable.is_booked
                      ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                      : selectedTable.occupancy_status === 'PARTIAL'
                        ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                  }`}
                >
                  {selectedTable.occupancy_status === 'PARTIAL'
                    ? `${selectedTable.available_seats ?? 0}/${selectedTable.chairs} FREE`
                    : selectedTable.is_booked
                      ? 'FULL / BOOKED'
                      : `${selectedTable.chairs} FREE`}
                </span>
              )}
            </div>

            {/* Active Parties on Shared / Booked Table */}
            {selectedTable &&
              selectedTable.active_bookings &&
              selectedTable.active_bookings.length > 0 && (
                <div className="p-2.5 rounded-xl bg-surface-secondary/80 border border-border space-y-1.5 text-[11px]">
                  <div className="font-medium text-muted uppercase tracking-wider text-[10px]">
                    Active Parties ({selectedTable.occupied_seats ?? 0}/{selectedTable.chairs} chairs)
                  </div>
                  {selectedTable.active_bookings.map((ab) => (
                    <div
                      key={ab.id}
                      className="flex items-center justify-between gap-2 text-foreground"
                    >
                      <span className="truncate">
                        {ab.booking_name} ({ab.guests} seats
                        {ab.seat_numbers && ab.seat_numbers.length > 0
                          ? ` ${ab.seat_numbers.map((s) => `#${s}`).join(',')}`
                          : ''}
                        {' • '}
                        {ab.seating_type || 'EXCLUSIVE'})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleChangeBookingStatus(ab.id, 'COMPLETED')}
                        className="text-emerald-500 hover:underline shrink-0"
                      >
                        Free
                      </button>
                    </div>
                  ))}
                </div>
              )}

            {/* Source & Seating Mode */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-[10px] uppercase tracking-wider text-muted font-medium">
                  Entry Type
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {(['RESERVATION', 'WALK_IN'] as TableBookingSource[]).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setBookingSource(src)}
                      className={`py-1.5 px-1.5 rounded-lg text-[10px] font-medium border ${
                        bookingSource === src
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-surface-secondary text-muted border-border'
                      }`}
                    >
                      {src === 'WALK_IN' ? 'Walk-In' : 'Reserve'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] uppercase tracking-wider text-muted font-medium">
                  Seating Mode
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {(['EXCLUSIVE', 'SHARED'] as TableSeatingType[]).map((st) => {
                    const disabled = st === 'SHARED' && !selectedTable?.allow_shared_seating;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={disabled}
                        onClick={() => setBookingSeatingType(st)}
                        className={`py-1.5 px-1.5 rounded-lg text-[10px] font-medium border ${
                          bookingSeatingType === st
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-surface-secondary text-muted border-border'
                        } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                      >
                        {st === 'EXCLUSIVE' ? 'Full Table' : 'Shared'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <Input
              label="Booking Name"
              value={bookingName}
              onChange={(e) => setBookingName(e.target.value)}
              placeholder="e.g. Jeff - Online Booking"
              required
            />
            <Input
              label="Phone Number (Optional)"
              value={bookingPhone}
              onChange={(e) => setBookingPhone(e.target.value)}
              placeholder="e.g. +91 98765 43210"
            />
            <div className="grid grid-cols-3 gap-2.5">
              <Input
                label="Time"
                type="time"
                value={bookingTimeSlot}
                onChange={(e) => setBookingTimeSlot(e.target.value)}
                required
              />
              <Input
                label="Hours"
                type="number"
                min={0.5}
                max={12}
                step={0.5}
                value={bookingDuration}
                onChange={(e) => setBookingDuration(Number(e.target.value))}
                required
              />
              <Input
                label="Guests"
                type="number"
                min={1}
                max={
                  selectedTable && (selectedTable.available_seats ?? 0) > 0
                    ? selectedTable.available_seats
                    : selectedTable?.chairs || 24
                }
                value={bookingGuests}
                onChange={(e) => setBookingGuests(Number(e.target.value))}
                required
              />
            </div>

            {selectedTable &&
              selectedTable.allow_shared_seating &&
              bookingSeatingType === 'SHARED' &&
              !selectedTable.is_booked && (
                <TableChairPicker
                  tableNumber={selectedTable.table_number}
                  shape={selectedTable.shape}
                  chairs={selectedTable.chairs}
                  occupiedSeatNumbers={selectedTable.occupied_seat_numbers || []}
                  selectedSeatNumbers={selectedSeats}
                  requiredSeats={Math.max(
                    1,
                    Math.min(
                      selectedTable.available_seats || selectedTable.chairs,
                      Number(bookingGuests) || 1
                    )
                  )}
                  onToggleSeat={handleToggleAdminSeat}
                />
              )}

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-wider font-medium text-muted">
                Payment Type
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['CASH', 'UPI', 'CARD', 'ONLINE'] as TableBookingPaymentMethod[]).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setBookingPaymentMethod(pm)}
                    className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                      bookingPaymentMethod === pm
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] uppercase tracking-wider text-muted font-medium">
                  Payment Status
                </label>
                <select
                  value={bookingPaymentStatus}
                  onChange={(e) =>
                    setBookingPaymentStatus(e.target.value as TableBookingPaymentStatus)
                  }
                  className="w-full bg-surface-secondary text-foreground text-xs rounded-xl px-3 py-2.5 border border-border focus:border-primary focus:outline-none"
                >
                  <option value="PENDING">PENDING</option>
                  <option value="PAID">PAID</option>
                  <option value="REFUNDED">REFUNDED</option>
                </select>
              </div>
              <Input
                label="Advance / Fee (₹)"
                type="number"
                min={0}
                step={10}
                value={bookingAmount}
                onChange={(e) => setBookingAmount(Number(e.target.value))}
              />
            </div>

            <Input
              label="Notes (Optional)"
              value={bookingNotes}
              onChange={(e) => setBookingNotes(e.target.value)}
              placeholder="e.g. Window seat, birthday cake"
            />

            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isBookingSubmitting}
              disabled={!selectedTable}
              className="w-full gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Book Selected Table</span>
            </Button>
          </form>
        </div>
      </div>

      {/* Full-Width Spacious Reservation Logs & Receipts Section */}
      <div className="rounded-2xl border border-border bg-surface p-6 shadow-luxury space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border/70 pb-4">
          <div>
            <h3 className="font-serif text-xl text-foreground flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              <span>Reservation Logs & Receipts</span>
              <span className="ml-1 px-2.5 py-0.5 rounded-full text-xs font-mono bg-primary/15 text-primary border border-primary/30">
                {filteredBookings.length} / {bookings.length}
              </span>
            </h3>
            <p className="text-xs text-muted mt-1">
              Inspect reservation schedules by date, time, table, payment method, and view printable receipts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLogDateFilter('')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                logDateFilter === ''
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-surface-secondary text-muted border-border hover:text-foreground'
              }`}
            >
              All Dates
            </button>
            <button
              type="button"
              onClick={() => setLogDateFilter(selectedDate)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                logDateFilter === selectedDate
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-surface-secondary text-muted border-border hover:text-foreground'
              }`}
            >
              Only {selectedDate}
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Search guest, phone, table #, receipt #..."
              className="w-full bg-surface-secondary text-foreground text-xs rounded-xl pl-9 pr-3.5 py-2.5 border border-border focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <input
              type="date"
              value={logDateFilter}
              onChange={(e) => setLogDateFilter(e.target.value)}
              aria-label="Filter logs by date"
              className="w-full bg-surface-secondary text-foreground text-xs rounded-xl px-3.5 py-2.5 border border-border focus:border-primary focus:outline-none"
            />
          </div>

          <select
            value={logStatusFilter}
            onChange={(e) => setLogStatusFilter(e.target.value)}
            aria-label="Filter by booking status"
            className="w-full bg-surface-secondary text-foreground text-xs rounded-xl px-3.5 py-2.5 border border-border focus:border-primary focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="BOOKED">BOOKED</option>
            <option value="OCCUPIED">OCCUPIED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={logPaymentMethodFilter}
              onChange={(e) => setLogPaymentMethodFilter(e.target.value)}
              aria-label="Filter by payment type"
              className="w-full bg-surface-secondary text-foreground text-xs rounded-xl px-2.5 py-2.5 border border-border focus:border-primary focus:outline-none"
            >
              <option value="ALL">All Pay Types</option>
              <option value="CASH">CASH</option>
              <option value="UPI">UPI</option>
              <option value="CARD">CARD</option>
              <option value="ONLINE">ONLINE</option>
            </select>

            <select
              value={logPaymentStatusFilter}
              onChange={(e) => setLogPaymentStatusFilter(e.target.value)}
              aria-label="Filter by payment status"
              className="w-full bg-surface-secondary text-foreground text-xs rounded-xl px-2.5 py-2.5 border border-border focus:border-primary focus:outline-none"
            >
              <option value="ALL">All Pay Status</option>
              <option value="PENDING">PENDING</option>
              <option value="PAID">PAID</option>
              <option value="REFUNDED">REFUNDED</option>
            </select>
          </div>
        </div>

        {/* Reservation Date-Time Table */}
        {filteredBookings.length === 0 ? (
          <div className="py-10 text-center rounded-xl border border-dashed border-border text-xs text-muted">
            No reservation logs match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-secondary/90 text-[11px] uppercase tracking-wider text-muted">
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Table / Floor</th>
                  <th className="py-3 px-4">Guest Details</th>
                  <th className="py-3 px-4">Payment Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions & Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredBookings.map((bk) => (
                  <tr
                    key={bk.id}
                    className="hover:bg-surface-secondary/50 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono text-[11px] text-primary font-semibold whitespace-nowrap">
                      {bk.receipt_number || bk.id.slice(0, 12).toUpperCase()}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-foreground">{bk.booking_date}</div>
                      <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-primary" />
                        <span>
                          {bk.time_slot} ({bk.duration_hours}h)
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-foreground">{bk.table_number}</div>
                      <div className="text-[11px] text-muted">{bk.floor_name}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <span>{bk.booking_name}</span>
                        {bk.seating_type === 'SHARED' && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/15 text-amber-500 border border-amber-500/30">
                            SHARED
                          </span>
                        )}
                        {bk.booking_source === 'WALK_IN' && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-primary/15 text-primary border border-primary/30">
                            WALK-IN
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted flex items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3 text-primary" /> {bk.guests} guests
                          {bk.seat_numbers && bk.seat_numbers.length > 0 && (
                            <span className="font-mono text-primary">
                              ({bk.seat_numbers.map((s) => `#${s}`).join(', ')})
                            </span>
                          )}
                        </span>
                        {bk.customer_phone && <span>• {bk.customer_phone}</span>}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-surface-secondary border border-border text-foreground">
                          <CreditCard className="w-3 h-3 text-primary" />
                          {bk.payment_method || 'CASH'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
                            bk.payment_status === 'PAID'
                              ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                              : bk.payment_status === 'REFUNDED'
                                ? 'bg-danger/10 text-danger border-danger/30'
                                : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                          }`}
                        >
                          {bk.payment_status || 'PENDING'}
                        </span>
                      </div>
                      {Number(bk.booking_amount || 0) > 0 && (
                        <div className="text-[11px] font-mono text-foreground mt-1">
                          {formatCurrency(bk.booking_amount)}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold border ${
                          bk.status === 'COMPLETED'
                            ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                            : bk.status === 'CANCELLED'
                              ? 'bg-danger/10 text-danger border-danger/30'
                              : 'bg-primary/15 text-primary border-primary/30'
                        }`}
                      >
                        {bk.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedReceiptBooking(bk)}
                          className="gap-1.5 text-xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-primary" />
                          <span>View</span>
                        </Button>
                        {(bk.status === 'BOOKED' || bk.status === 'OCCUPIED') && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleChangeBookingStatus(bk.id, 'COMPLETED')}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-success bg-success/10 hover:bg-success/20 transition-colors"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleChangeBookingStatus(bk.id, 'CANCELLED')}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-danger bg-danger/10 hover:bg-danger/20 transition-colors"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reservation Receipt Modal */}
      {selectedReceiptBooking && (
        <Modal
          isOpen={!!selectedReceiptBooking}
          onClose={() => setSelectedReceiptBooking(null)}
          title="Reservation Receipt"
          subtitle={`Receipt #${selectedReceiptBooking.receipt_number || selectedReceiptBooking.id}`}
          maxWidth="lg"
        >
          <div className="space-y-5">
            {/* Header Summary */}
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-primary font-semibold flex items-center gap-1.5">
                  <Receipt className="w-4 h-4" />
                  <span>{selectedRestaurant?.restaurant_name || 'Table Reservation'}</span>
                </p>
                <p className="text-sm font-medium text-foreground mt-1">
                  {selectedBranch
                    ? `${selectedBranch.branch_name} (${selectedBranch.city})`
                    : 'Branch Reservation'}
                </p>
                <p className="text-[11px] text-muted mt-0.5">
                  Booked on {formatDate(selectedReceiptBooking.created_at)}
                </p>
              </div>
              <div className="text-right space-y-1">
                <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-primary/15 text-primary border border-primary/30">
                  {selectedReceiptBooking.status}
                </span>
                <p className="text-[11px] font-mono text-muted">
                  ID: {selectedReceiptBooking.id}
                </p>
              </div>
            </div>

            {/* Key Reservation Details Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 rounded-xl bg-surface-secondary/70 border border-border p-4 text-xs">
              <div>
                <span className="text-muted block text-[11px]">Guest Name</span>
                <span className="font-semibold text-foreground">
                  {selectedReceiptBooking.booking_name}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px]">Phone Number</span>
                <span className="font-medium text-foreground">
                  {selectedReceiptBooking.customer_phone || 'Not provided'}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px]">Party Size</span>
                <span className="font-medium text-foreground">
                  {selectedReceiptBooking.guests} Guest(s)
                  {selectedReceiptBooking.seat_numbers &&
                  selectedReceiptBooking.seat_numbers.length > 0
                    ? ` (Chairs: ${selectedReceiptBooking.seat_numbers.map((s) => `#${s}`).join(', ')})`
                    : ''}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px]">Table & Zone</span>
                <span className="font-semibold text-foreground">
                  {selectedReceiptBooking.table_number} • {selectedReceiptBooking.floor_name}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px]">Reservation Date</span>
                <span className="font-medium text-foreground">
                  {selectedReceiptBooking.booking_date}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px]">Time Slot & Duration</span>
                <span className="font-medium text-foreground">
                  {selectedReceiptBooking.time_slot} ({selectedReceiptBooking.duration_hours} hrs)
                </span>
              </div>
            </div>

            {selectedReceiptBooking.notes && (
              <div className="rounded-xl bg-surface-secondary/50 border border-border p-3 text-xs">
                <span className="text-[11px] uppercase tracking-wider text-muted block mb-1">
                  Special Notes
                </span>
                <p className="text-foreground">{selectedReceiptBooking.notes}</p>
              </div>
            )}

            {/* Payment Details & Quick Update */}
            <div className="rounded-xl bg-surface-secondary border border-border p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-primary" />
                  <span>Payment & Receipt Summary</span>
                </span>
                <span className="font-mono text-base font-bold text-primary">
                  {formatCurrency(selectedReceiptBooking.booking_amount || 0)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/70">
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-muted block">
                    Payment Type
                  </label>
                  <select
                    disabled={isUpdatingPayment}
                    value={selectedReceiptBooking.payment_method || 'CASH'}
                    onChange={(e) =>
                      handleUpdateBookingPayment(selectedReceiptBooking.id, {
                        payment_method: e.target.value as TableBookingPaymentMethod,
                      })
                    }
                    className="w-full bg-surface text-foreground text-xs rounded-xl px-3 py-2 border border-border focus:border-primary focus:outline-none"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">CARD</option>
                    <option value="ONLINE">ONLINE</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-muted block">
                    Payment Status
                  </label>
                  <select
                    disabled={isUpdatingPayment}
                    value={selectedReceiptBooking.payment_status || 'PENDING'}
                    onChange={(e) =>
                      handleUpdateBookingPayment(selectedReceiptBooking.id, {
                        payment_status: e.target.value as TableBookingPaymentStatus,
                      })
                    }
                    className="w-full bg-surface text-foreground text-xs rounded-xl px-3 py-2 border border-border focus:border-primary focus:outline-none"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="PAID">PAID</option>
                    <option value="REFUNDED">REFUNDED</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setSelectedReceiptBooking(null)}
              >
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
