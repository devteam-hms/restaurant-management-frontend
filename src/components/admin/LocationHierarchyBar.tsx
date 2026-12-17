import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, GitBranch, Store } from 'lucide-react';
import { CustomSelect } from '@/components/common/CustomSelect';
import { TokenStorage } from '@/lib/token-storage';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchBranches } from '@/store/slices/branchSlice';
import { fetchRestaurants } from '@/store/slices/restaurantSlice';
import { BranchItem } from '@/types/branch';
import { RestaurantItem } from '@/types/restaurant';

const CURRENT_BRANCH_ID_KEY = 'rms_current_branch_id';

export interface SelectedLocationContext {
  restaurantId: string;
  branchId: string;
  restaurant: RestaurantItem | null;
  branch: BranchItem | null;
}

interface LocationHierarchyBarProps {
  subtitle?: string;
  onChange?: (location: SelectedLocationContext) => void;
}

export const LocationHierarchyBar: React.FC<LocationHierarchyBarProps> = ({
  subtitle = 'Select the restaurant and branch you are managing',
  onChange,
}) => {
  const dispatch = useAppDispatch();
  const {
    items: restaurants,
    isLoading: loadingRestaurants,
    hasLoaded: restaurantsLoaded,
  } = useAppSelector((state) => state.restaurants);
  const { items: branches, isLoading: loadingBranches } = useAppSelector((state) => state.branches);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    () => TokenStorage.getCurrentRestaurantId() || ''
  );
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() =>
    typeof window !== 'undefined' ? localStorage.getItem(CURRENT_BRANCH_ID_KEY) || '' : ''
  );
  const loadedRestaurantForBranches = useRef<string>('');

  // Load restaurants once if not yet loaded
  useEffect(() => {
    if (restaurantsLoaded || loadingRestaurants) return;
    dispatch(fetchRestaurants({ page: 1, limit: 100 }))
      .unwrap()
      .catch(() => {
        // Store keeps error state cleanly without spamming unrelated pages
      });
  }, [dispatch, restaurantsLoaded, loadingRestaurants]);

  // Keep selectedRestaurantId valid whenever restaurants populate
  useEffect(() => {
    if (restaurants.length === 0) return;
    const savedId = TokenStorage.getCurrentRestaurantId();
    const targetId =
      selectedRestaurantId && restaurants.some((r) => r.restaurant_id === selectedRestaurantId)
        ? selectedRestaurantId
        : savedId && restaurants.some((r) => r.restaurant_id === savedId)
          ? savedId
          : restaurants[0].restaurant_id;

    if (targetId !== selectedRestaurantId) {
      setSelectedRestaurantId(targetId);
    }
    TokenStorage.setCurrentRestaurantId(targetId);
  }, [restaurants, selectedRestaurantId]);

  // Load branches belonging to the selected restaurant only
  useEffect(() => {
    if (!selectedRestaurantId) {
      setSelectedBranchId('');
      return;
    }
    if (loadedRestaurantForBranches.current === selectedRestaurantId) {
      return;
    }
    loadedRestaurantForBranches.current = selectedRestaurantId;

    dispatch(fetchBranches({ restaurant_id: selectedRestaurantId }))
      .unwrap()
      .then((res) => {
        const list = res?.data || [];
        if (list.length === 0) {
          setSelectedBranchId('');
          if (typeof window !== 'undefined') localStorage.removeItem(CURRENT_BRANCH_ID_KEY);
          return;
        }
        const savedBranch =
          typeof window !== 'undefined' ? localStorage.getItem(CURRENT_BRANCH_ID_KEY) : null;
        const validBranchId =
          savedBranch && list.some((b) => b.branch_id === savedBranch)
            ? savedBranch
            : list[0].branch_id;
        setSelectedBranchId(validBranchId);
        if (typeof window !== 'undefined') {
          localStorage.setItem(CURRENT_BRANCH_ID_KEY, validBranchId);
        }
      })
      .catch((err: any) => {
        if (err?.name === 'ConditionError') return;
        loadedRestaurantForBranches.current = '';
        setSelectedBranchId('');
      });
  }, [selectedRestaurantId, dispatch]);

  const scopedBranches = useMemo(
    () => branches.filter((b) => !selectedRestaurantId || b.restaurant_id === selectedRestaurantId),
    [branches, selectedRestaurantId]
  );

  // Sync valid branch if branches updated externally
  useEffect(() => {
    if (!selectedRestaurantId) return;
    if (scopedBranches.length === 0) {
      if (selectedBranchId) setSelectedBranchId('');
      return;
    }
    if (!scopedBranches.some((b) => b.branch_id === selectedBranchId)) {
      const nextBranchId = scopedBranches[0].branch_id;
      setSelectedBranchId(nextBranchId);
      if (typeof window !== 'undefined') {
        localStorage.setItem(CURRENT_BRANCH_ID_KEY, nextBranchId);
      }
    }
  }, [scopedBranches, selectedBranchId, selectedRestaurantId]);

  const currentRestaurant = useMemo(
    () => restaurants.find((r) => r.restaurant_id === selectedRestaurantId) || null,
    [restaurants, selectedRestaurantId]
  );

  const currentBranch = useMemo(
    () => scopedBranches.find((b) => b.branch_id === selectedBranchId) || null,
    [scopedBranches, selectedBranchId]
  );

  useEffect(() => {
    onChangeRef.current?.({
      restaurantId: selectedRestaurantId,
      branchId: selectedBranchId,
      restaurant: currentRestaurant,
      branch: currentBranch,
    });
  }, [selectedRestaurantId, selectedBranchId, currentRestaurant, currentBranch]);

  const handleRestaurantChange = (restaurantId: string) => {
    setSelectedRestaurantId(restaurantId);
    TokenStorage.setCurrentRestaurantId(restaurantId);
    setSelectedBranchId('');
    if (typeof window !== 'undefined') {
      localStorage.removeItem(CURRENT_BRANCH_ID_KEY);
    }
    loadedRestaurantForBranches.current = '';
  };

  const handleBranchChange = (branchId: string) => {
    setSelectedBranchId(branchId);
    if (typeof window !== 'undefined') {
      localStorage.setItem(CURRENT_BRANCH_ID_KEY, branchId);
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-surface border border-border shadow-luxury">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/30 text-primary flex items-center justify-center shrink-0">
            <Store className="w-5 h-5 text-primary" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-[0.2em] text-primary font-bold block">
              Location Hierarchy
            </span>
            <h3 className="font-serif text-lg font-normal text-foreground">
              Select Restaurant &amp; Branch
            </h3>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full lg:w-auto">
          <div className="w-full sm:w-64">
            <CustomSelect
              label="Restaurant"
              icon={<Building2 className="w-5 h-5" />}
              value={selectedRestaurantId}
              onChange={handleRestaurantChange}
              disabled={loadingRestaurants || restaurants.length === 0}
              placeholder={
                loadingRestaurants
                  ? 'Loading restaurants...'
                  : restaurants.length === 0
                    ? 'No restaurants found'
                    : 'Select Restaurant'
              }
              options={restaurants.map((r) => ({
                value: r.restaurant_id,
                label: r.restaurant_name,
              }))}
            />
          </div>

          <div className="w-full sm:w-64">
            <CustomSelect
              label="Branch Location"
              icon={<GitBranch className="w-5 h-5" />}
              value={selectedBranchId}
              onChange={handleBranchChange}
              disabled={loadingBranches || scopedBranches.length === 0}
              placeholder={
                loadingBranches
                  ? 'Loading branches...'
                  : scopedBranches.length === 0
                    ? 'No branches under this restaurant'
                    : 'Select Branch'
              }
              options={scopedBranches.map((b) => ({
                value: b.branch_id,
                label: b.branch_name,
                sublabel: b.city ? `${b.city}${b.capacity ? ` (Capacity: ${b.capacity})` : ''}` : undefined,
              }))}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
