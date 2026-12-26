import { useEffect, useMemo, useState } from 'react';
import type {
  LabOrder,
  LabOrderStatus,
  MaintenanceStatus,
  MaintenanceTicket,
  SupplierCompany,
  SupplyOrder,
  SupplyOrderStatus,
} from '../types/dental.ts';
import { StatusText } from './StatusText.tsx';

export type RequestsTab = 'supplies' | 'maintenance' | 'labs';

interface RequestsTrackerProps {
  supplyOrders: SupplyOrder[];
  maintenanceTickets: MaintenanceTicket[];
  labOrders: LabOrder[];
  suppliers?: SupplierCompany[];
  initialTab?: RequestsTab;
  allowedTabs?: RequestsTab[];
  canUpdateSupplyStatus?: boolean;
  onUpdateSupplyStatus: (id: string, status: SupplyOrderStatus) => Promise<void>;
  onUpdateMaintenanceStatus: (id: string, status: MaintenanceStatus) => Promise<void>;
  onUpdateLabStatus: (id: string, status: LabOrderStatus) => Promise<void>;
}

const ALL_REQUEST_TABS: RequestsTab[] = ['supplies', 'maintenance', 'labs'];

export function RequestsTracker({
  supplyOrders,
  maintenanceTickets,
  labOrders,
  suppliers = [],
  initialTab = 'supplies',
  allowedTabs = ALL_REQUEST_TABS,
  canUpdateSupplyStatus = false,
  onUpdateSupplyStatus,
  onUpdateMaintenanceStatus,
  onUpdateLabStatus,
}: RequestsTrackerProps) {
  const visibleTabs = allowedTabs.length > 0 ? allowedTabs : ALL_REQUEST_TABS;
  const resolvedInitialTab = visibleTabs.includes(initialTab) ? initialTab : visibleTabs[0];
  const [activeTab, setActiveTab] = useState<RequestsTab>(resolvedInitialTab);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [supplyActionError, setSupplyActionError] = useState('');

  const supplierById = useMemo(() => {
    const map = new Map<string, SupplierCompany>();
    for (const s of suppliers) map.set(s.id, s);
    return map;
  }, [suppliers]);

  function getOrderShortageMessage(order: SupplyOrder): string | null {
    if (order.status !== 'جديد' || order.stockDeducted) return null;
    const sup = supplierById.get(order.supplierId);
    if (!sup) return null;
    for (const item of order.items) {
      const prod = sup.catalog.find((p) => p.id === item.productId);
      if (prod && typeof prod.stockQty === 'number' && prod.stockQty < item.qty) {
        return `نقص مخزون: ${item.name} (${prod.stockQty}/${item.qty})`;
      }
    }
    return null;
  }

  async function handleSupplyStatusChange(orderId: string, status: SupplyOrderStatus) {
    setSupplyActionError('');
    setUpdatingOrderId(orderId);
    try {
      await onUpdateSupplyStatus(orderId, status);
    } catch (err) {
      setSupplyActionError(
        err instanceof Error ? err.message : 'تعذر تحديث حالة الطلب أو ربطه بالمخزون.'
      );
    } finally {
      setUpdatingOrderId(null);
    }
  }

  useEffect(() => {
    setActiveTab(visibleTabs.includes(initialTab) ? initialTab : visibleTabs[0]);
  }, [initialTab, allowedTabs]);

  return (
    <div className="space-y-5">
      {/* Clean Underline Tabs */}
      <div className="flex flex-wrap items-center gap-6 border-b border-slate-200/80 pb-3">
        {visibleTabs.includes('supplies') && (
          <button
            type="button"
            onClick={() => setActiveTab('supplies')}
            className={`relative pb-3 -mb-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'supplies'
                ? 'border-b-2 border-blue-700 text-blue-900'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            طلبات الخامات ({supplyOrders.length})
          </button>
        )}
        {visibleTabs.includes('maintenance') && (
          <button
            type="button"
            onClick={() => setActiveTab('maintenance')}
            className={`relative pb-3 -mb-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'maintenance'
                ? 'border-b-2 border-blue-700 text-blue-900'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            بلاغات الصيانة ({maintenanceTickets.length})
          </button>
        )}
        {visibleTabs.includes('labs') && (
          <button
            type="button"
            onClick={() => setActiveTab('labs')}
            className={`relative pb-3 -mb-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'labs'
                ? 'border-b-2 border-blue-700 text-blue-900'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            حالات المعامل ({labOrders.length})
          </button>
        )}
      </div>

      {/* Supply Orders Table */}
      {activeTab === 'supplies' && (
        <div className="clinical-surface overflow-hidden rounded-2xl">
          {!canUpdateSupplyStatus && supplyOrders.length > 0 && (
            <div className="border-b border-slate-200/80 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-600">
              يتم تحديث حالة طلبات الخامات من قِبل شركة الخامات فقط.
            </div>
          )}
          {supplyActionError && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
              {supplyActionError}
            </div>
          )}
          {supplyOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              لا توجد طلبات توريد حالياً.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">شركة التوريد / العميل</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">الأصناف</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">الإجمالي</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">الحالة</th>
                    {canUpdateSupplyStatus && (
                      <th className="px-4 py-3.5 whitespace-nowrap">تحديث</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {supplyOrders.map((order) => {
                    const shortageMsg = canUpdateSupplyStatus
                      ? getOrderShortageMessage(order)
                      : null;
                    const isUpdating = updatingOrderId === order.id;

                    return (
                      <tr key={order.id} className="transition-colors hover:bg-slate-50/80">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">{order.supplierName}</div>
                          {(order.customerName || order.deliveryAddress) && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {[order.customerName, order.deliveryAddress].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {order.items.map((it) => `${it.name} (×${it.qty})`).join(' · ')}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {order.totalAmount.toLocaleString('en-US')} ج.م
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="space-y-0.5">
                            <StatusText status={order.status} />
                            {canUpdateSupplyStatus && order.stockRestoredAt && (
                              <div className="text-[10px] font-semibold text-sky-700">
                                تم إرجاع المخزون
                              </div>
                            )}
                            {canUpdateSupplyStatus &&
                              order.stockDeducted &&
                              !order.stockRestoredAt && (
                                <div className="text-[10px] font-semibold text-slate-500">
                                  مخصوم من المخزون
                                </div>
                              )}
                            {shortageMsg && (
                              <div className="text-[10px] font-bold text-rose-700">
                                {shortageMsg}
                              </div>
                            )}
                          </div>
                        </td>
                        {canUpdateSupplyStatus && (
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              {order.status === 'جديد' && (
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => void handleSupplyStatusChange(order.id, 'مؤكد')}
                                  className="rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                                >
                                  {isUpdating ? 'جاري...' : 'تأكيد الطلب'}
                                </button>
                              )}
                              <select
                                value={order.status}
                                disabled={isUpdating}
                                onChange={(e) =>
                                  void handleSupplyStatusChange(
                                    order.id,
                                    e.target.value as SupplyOrderStatus
                                  )
                                }
                                aria-label={`تحديث حالة طلب ${order.id}`}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-600 disabled:opacity-50"
                              >
                                <option value="جديد">جديد</option>
                                <option value="مؤكد">مؤكد</option>
                                <option value="قيد التجهيز">قيد التجهيز</option>
                                <option value="في الطريق">في الطريق</option>
                                <option value="تم التسليم">تم التسليم</option>
                                <option value="ملغي">ملغي</option>
                              </select>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Maintenance Tickets Table */}
      {activeTab === 'maintenance' && (
        <div className="clinical-surface overflow-hidden rounded-2xl">
          {maintenanceTickets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              لا توجد بلاغات صيانة حالياً.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">الجهاز</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">شركة الصيانة</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">الأولوية</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">الحالة</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">تحديث</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {maintenanceTickets.map((tkt) => (
                    <tr key={tkt.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{tkt.equipmentType}</div>
                        <div className="text-xs text-slate-500">{tkt.equipmentBrand}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-800">
                        {tkt.companyName}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusText status={tkt.urgency} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusText status={tkt.status} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <select
                          value={tkt.status}
                          onChange={(e) =>
                            onUpdateMaintenanceStatus(tkt.id, e.target.value as MaintenanceStatus)
                          }
                          aria-label={`تحديث حالة بلاغ ${tkt.id}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-600"
                        >
                          <option value="مفتوح">مفتوح</option>
                          <option value="تم تعيين مهندس">تم تعيين مهندس</option>
                          <option value="جاري الإصلاح">جاري الإصلاح</option>
                          <option value="مكتمل">مكتمل</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Lab Orders Table */}
      {activeTab === 'labs' && (
        <div className="clinical-surface overflow-hidden rounded-2xl">
          {labOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              لا توجد حالات معامل حالياً.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">المريض</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">المعمل</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">الخامة</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">التكلفة</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">الحالة</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">تحديث</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {labOrders.map((order) => (
                    <tr key={order.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{order.patientName}</div>
                        <div className="font-mono text-xs tabular-nums text-slate-500">
                          أسنان {order.toothNumbers}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-800">
                        {order.labName}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {order.material} · {order.shade}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                        {order.estimatedCost.toLocaleString('en-US')} ج.م
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusText status={order.status} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <select
                          value={order.status}
                          onChange={(e) =>
                            onUpdateLabStatus(order.id, e.target.value as LabOrderStatus)
                          }
                          aria-label={`تحديث حالة معمل ${order.id}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-600"
                        >
                          <option value="مرسل للمعمل">مرسل للمعمل</option>
                          <option value="قيد التصنيع">قيد التصنيع</option>
                          <option value="جاهز للتسليم">جاهز للتسليم</option>
                          <option value="تم الاستلام">تم الاستلام</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
