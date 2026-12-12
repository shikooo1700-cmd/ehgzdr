import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Truck,
  Wrench,
  XCircle,
} from 'lucide-react';
import type {
  BookingStatus,
  LabOrderStatus,
  MaintenanceStatus,
  MaintenanceUrgency,
  SupplyOrderStatus,
} from '../types/dental.ts';

type AnyStatus =
  | BookingStatus
  | SupplyOrderStatus
  | MaintenanceStatus
  | MaintenanceUrgency
  | LabOrderStatus;

export function StatusText({ status }: { status: AnyStatus }) {
  switch (status) {
    case 'مؤكد':
    case 'مكتمل':
    case 'تم التسليم':
    case 'تم الاستلام':
    case 'جاهز للتسليم':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'قيد الكشف':
    case 'قيد التجهيز':
    case 'قيد التصنيع':
    case 'جاري الإصلاح':
    case 'تم تعيين مهندس':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 whitespace-nowrap">
          <Loader2 className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'في الطريق':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 whitespace-nowrap">
          <Truck className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'في الانتظار':
    case 'جديد':
    case 'مفتوح':
    case 'مرسل للمعمل':
    case 'صيانة دورية':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'عاجل':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Wrench className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'طارئ':
    case 'ملغي':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 whitespace-nowrap">
          {status === 'طارئ' ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <XCircle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{status}</span>
        </span>
      );
    default:
      return <span className="text-xs font-medium text-slate-600">{status}</span>;
  }
}
