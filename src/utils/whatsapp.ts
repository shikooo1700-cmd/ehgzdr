export const CLINIC_INFO = {
  name: 'عيادة سَنَد التخصصية لطب الأسنان',
  address: '١٤ شارع الثورة، مصر الجديدة، القاهرة',
  phone: '01024589100',
};

export function formatWhatsAppPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `2${digits}`;
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    return `20${digits.slice(1)}`;
  }
  return digits;
}

export function buildAppointmentReminderMessage(params: {
  patientName: string;
  date: string;
  timeSlot: string;
  doctorName: string;
  chairNumber?: string;
  procedure: string;
  isConfirmation?: boolean;
}): string {
  const doctorShort = params.doctorName.split('—')[0].trim();
  const intro = params.isConfirmation
    ? `مرحباً ${params.patientName}، تم تأكيد موعدكم في ${CLINIC_INFO.name}.`
    : `مرحباً ${params.patientName}، تذكير بموعدكم القادم في ${CLINIC_INFO.name}.`;

  const lines = [
    intro,
    '',
    'تفاصيل الموعد:',
    `- التاريخ: ${params.date}`,
    `- الساعة: ${params.timeSlot}`,
    `- الطبيب المعالج: ${doctorShort}`,
    params.chairNumber ? `- العيادة: ${params.chairNumber}` : null,
    `- الإجراء: ${params.procedure}`,
    '',
    `العنوان: ${CLINIC_INFO.address}`,
    `للتأكيد أو التعديل يرجى التواصل على: ${CLINIC_INFO.phone}`,
    'نرجو الحضور قبل الموعد بـ ١٠ دقائق. نتمنى لكم دوام الصحة.',
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

export function buildWhatsAppUrl(rawPhone: string, message: string): string {
  const formatted = formatWhatsAppPhone(rawPhone);
  const encoded = encodeURIComponent(message);
  return formatted ? `https://wa.me/${formatted}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildAppShareMessage(appUrl: string): string {
  const lines = [
    'منصة «دكتورى» — إدارة العيادات والخدمات الطبية لطب الأسنان',
    '',
    'منصة متكاملة لأطباء وعيادات الأسنان تشمل:',
    '- شركات توريد الخامات الطبية والمستلزمات',
    '- شركات صيانة الأجهزة الطبية وكراسي الأسنان',
    '- المعامل الفنية للتركيبات الرقمية CAD/CAM',
    '- تنظيم حجوزات المرضى، ملخص التكاليف والأرصدة، وتذكيرات واتساب',
    '',
    `رابط التطبيق: ${appUrl}`,
  ];
  return lines.join('\n');
}

