import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMerchantStore } from '@/components/tenant/store-context';
import { readItcLedger, saveItcLedger, subscribeItcLedger } from '@/lib/itc-ledger';
import { validPeriod } from '../utils/rule88a';

export function useItcLedger(period: string) {
  const store = useMerchantStore();
  const businessId = store?.business.id || '';
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ['gst-itc', businessId, period],
    queryFn: ({ signal }) => readItcLedger(businessId, period, signal),
    enabled: Boolean(businessId) && validPeriod(period),
    staleTime: 5000, refetchInterval: 20000, retry: 1,
  });
  useEffect(() => {
    if (!businessId) return;
    return subscribeItcLedger(businessId, () => { void cache.invalidateQueries({ queryKey: ['gst-itc', businessId] }); });
  }, [businessId, cache]);
  const save = useMutation({
    mutationFn: saveItcLedger,
    onSuccess: (row, payload) => {
      cache.setQueryData(['gst-itc', payload.business_id, payload.period_month], row);
      void cache.invalidateQueries({ queryKey: ['gst-itc', payload.business_id, payload.period_month] });
    },
  });
  return { ...query, save, businessId };
}