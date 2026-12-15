import type { DoctorProfile, WorkspaceData } from '../types/dental.ts';

import { getTodayIso, getTomorrowIso } from '../utils/dateSync.ts';

export { getTodayIso, getTomorrowIso };

export const DOCTORS_LIST: string[] = [];

export const CHAIRS_LIST = ['عيادة 1', 'عيادة 2', 'عيادة 3', 'عيادة 4', 'عيادة 5', 'عيادة 6'];

export const MEDICAL_SPECIALTIES = [
  'أسنان',
  'باطنة',
  'رمد',
  'أطفال',
  'نساء وتوليد',
  'عظام',
  'أنف وأذن وحنجرة',
  'جلدية',
  'قلب وأوعية دموية',
  'مخ وأعصاب',
  'جراحة عامة',
  'مسالك بولية',
  'نفسية وعصبية',
  'تغذية وعلاج السمنة',
] as const;

export const COMPANY_TARGET_SPECIALTIES = [
  ...MEDICAL_SPECIALTIES,
  'جميع التخصصات الطبية',
] as const;

export const DOCTORS_DIRECTORY: DoctorProfile[] = [];

export const INITIAL_WORKSPACE_DATA: WorkspaceData = {
  suppliers: [],
  maintenanceCompanies: [],
  labs: [],
  bookings: [],
  supplyOrders: [],
  maintenanceTickets: [],
  labOrders: [],
};
