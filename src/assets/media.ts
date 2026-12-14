import clinicHeroImg from './images/dental_clinic_hero_1794526569232.jpg';
import clinicNurseHeroImg from './images/arab_nurse_chart_1795780312103.jpg';
import hospitalInteriorImg from './images/modern_hospital_interior_1795867913760.jpg';
import clinicManagementIconImg from './images/ehgez_red_notebook_square.png';
import suppliesCatalogImg from './images/dental_supplies_catalog_1794526569502.jpg';
import equipmentTechImg from './images/dental_equipment_tech_1794526570254.jpg';
import labCadcamImg from './images/dental_lab_cadcam_1794526569727.jpg';
import supplierEliteImg from './images/supplier_elite_composites_1794527777259.jpg';
import supplierMedicalProImg from './images/supplier_medicalpro_implants_1794527777385.jpg';
import supplierPureCareImg from './images/supplier_purecare_sterile_1794527778300.jpg';
import supplierDeltaDentImg from './images/supplier_deltadent_ortho_1794527778543.jpg';
import supplierRoyalEndoImg from './images/supplier_royal_endo_1794538166273.jpg';
import supplierPrimeSmileImg from './images/supplier_primesmile_whitening_1794538167048.jpg';
import supplierAlphaMedImg from './images/supplier_alphamed_xray_1794538166659.jpg';
import supplierTrustCareImg from './images/supplier_trustcare_pediatric_1794538166983.jpg';
import supplierSmileTechImg from './images/supplier_smiletech_cadcam_1794538168232.jpg';
import supplierGoldHorizonImg from './images/supplier_goldhorizon_consumables_1794538167724.jpg';
import xrayPanoramicImg from './images/xray_panoramic_scan_1794594991188.jpg';
import xrayPeriapicalImg from './images/xray_periapical_endo_1794594991526.jpg';
import xrayCbctImg from './images/xray_cbct_implant_1794594991476.jpg';
import doctorAhmedImg from './images/doctor_ahmed_menshawy_1794692082778.jpg';
import doctorSaraImg from './images/doctor_sara_abdelrahman_1794692083455.jpg';
import doctorKareemImg from './images/doctor_kareem_shenawy_1794692084247.jpg';
import doctorNourhanImg from './images/doctor_nourhan_fouad_1794692083926.jpg';
import doctorOmarImg from './images/doctor_omar_haddad_1794692084619.jpg';

export const MEDIA_ASSETS = {
  clinicHero: clinicHeroImg,
  clinicNurseHero: clinicNurseHeroImg,
  hospitalInterior: hospitalInteriorImg,
  clinicManagementIcon: clinicManagementIconImg,
  suppliesCatalog: suppliesCatalogImg,
  equipmentTech: equipmentTechImg,
  labCadcam: labCadcamImg,
} as const;

export const DOCTOR_PORTRAITS: Record<string, string> = {
  'doc-1': doctorAhmedImg,
  'doc-2': doctorSaraImg,
  'doc-3': doctorKareemImg,
  'doc-4': doctorNourhanImg,
  'doc-5': doctorOmarImg,
};

export const SUPPLIER_IMAGES: Record<string, string> = {
  'sup-1': supplierEliteImg,
  'sup-2': supplierMedicalProImg,
  'sup-3': supplierPureCareImg,
  'sup-4': supplierDeltaDentImg,
  'sup-5': supplierRoyalEndoImg,
  'sup-6': supplierPrimeSmileImg,
  'sup-7': supplierAlphaMedImg,
  'sup-8': supplierTrustCareImg,
  'sup-9': supplierSmileTechImg,
  'sup-10': supplierGoldHorizonImg,
};

export const XRAY_PRESETS: Record<string, string> = {
  'preset:panoramic': xrayPanoramicImg,
  'preset:periapical': xrayPeriapicalImg,
  'preset:cbct': xrayCbctImg,
};

export function resolveXrayUrl(url: string): string {
  return XRAY_PRESETS[url] ?? url;
}

export const PRODUCT_IMAGE_PRESETS: Array<{ key: string; label: string; src: string }> = [
  { key: 'preset:sup-1', label: 'كمبوزيت وحشوات', src: supplierEliteImg },
  { key: 'preset:sup-2', label: 'زراعة وغرسات', src: supplierMedicalProImg },
  { key: 'preset:sup-3', label: 'تعقيم ومستهلكات', src: supplierPureCareImg },
  { key: 'preset:sup-4', label: 'مستلزمات تقويم', src: supplierDeltaDentImg },
  { key: 'preset:sup-5', label: 'مبارد وعلاج جذور', src: supplierRoyalEndoImg },
  { key: 'preset:sup-6', label: 'تبييض وتجميل', src: supplierPrimeSmileImg },
  { key: 'preset:sup-7', label: 'أفلام وأشعة', src: supplierAlphaMedImg },
  { key: 'preset:sup-8', label: 'طب أسنان أطفال', src: supplierTrustCareImg },
  { key: 'preset:sup-9', label: 'خامات كاد كام', src: supplierSmileTechImg },
  { key: 'preset:sup-10', label: 'مواد استهلاكية', src: supplierGoldHorizonImg },
];

export function resolveProductImageUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('preset:')) {
    const key = url.slice('preset:'.length);
    return SUPPLIER_IMAGES[key] ?? suppliesCatalogImg;
  }
  return url;
}
