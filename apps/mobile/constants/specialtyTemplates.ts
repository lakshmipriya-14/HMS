export interface SpecialtyField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'multiline';
  placeholder?: string;
  options?: string[];
  unit?: string;
}

export interface SpecialtyTemplate {
  specialtyKey: string;
  title: string;
  iconName: string;
  color: string;
  fields: SpecialtyField[];
}

export const SPECIALTY_TEMPLATES: Record<string, SpecialtyTemplate> = {
  CARDIOLOGY: {
    specialtyKey: 'CARDIOLOGY',
    title: 'Cardiology Clinical Assessment',
    iconName: 'HeartPulse',
    color: '#EF4444',
    fields: [
      { id: 'ecgFindings', label: '12-Lead ECG Findings', type: 'text', placeholder: 'e.g. Normal sinus rhythm, ST elevation in V1-V4' },
      { id: 'heartRate', label: 'Resting Heart Rate', type: 'number', placeholder: '72', unit: 'bpm' },
      { id: 'bloodPressure', label: 'Resting Blood Pressure', type: 'text', placeholder: '120/80', unit: 'mmHg' },
      { id: 'nyhaClass', label: 'NYHA Functional Class', type: 'select', options: ['Class I (No limitation)', 'Class II (Slight limitation)', 'Class III (Marked limitation)', 'Class IV (Inability to carry out physical activity)'] },
      { id: 'echoFindings', label: 'Echocardiogram (LVEF %)', type: 'text', placeholder: 'LVEF 55%, No regional wall motion abnormality' },
      { id: 'cardiacRisk', label: 'Cardiovascular Risk Category', type: 'select', options: ['Low Risk', 'Moderate Risk', 'High Risk', 'Very High (Known CAD/Post-PCI)'] },
    ],
  },
  NEUROLOGY: {
    specialtyKey: 'NEUROLOGY',
    title: 'Neurological Examination',
    iconName: 'Brain',
    color: '#8B5CF6',
    fields: [
      { id: 'gcsScore', label: 'Glasgow Coma Scale (GCS)', type: 'select', options: ['15/15 (E4 V5 M6 - Normal)', '13-14 (Mild Injury)', '9-12 (Moderate Injury)', '< 8 (Severe Coma)'] },
      { id: 'motorPower', label: 'Motor Power (MRC Scale)', type: 'select', options: ['5/5 (Normal Power)', '4/5 (Active movement against resistance)', '3/5 (Active movement against gravity)', '2/5 (Movement with gravity eliminated)', '1/5 (Flicker)', '0/5 (No movement)'] },
      { id: 'cranialNerves', label: 'Cranial Nerves Examination', type: 'text', placeholder: 'CN II-XII intact, PERRLA 3mm' },
      { id: 'seizureHistory', label: 'Seizure Profile & Aura', type: 'text', placeholder: 'Frequency, aura, post-ictal state' },
      { id: 'neuroImaging', label: 'Brain CT / MRI Impression', type: 'text', placeholder: 'No acute infarct or intracranial haemorrhage' },
    ],
  },
  ORTHOPAEDICS: {
    specialtyKey: 'ORTHOPAEDICS',
    title: 'Orthopaedic & Joint Assessment',
    iconName: 'Bone',
    color: '#F59E0B',
    fields: [
      { id: 'jointAffected', label: 'Anatomical Joint / Bone Affected', type: 'text', placeholder: 'Right Knee / Left Distal Radius' },
      { id: 'rangeOfMotion', label: 'Range of Motion (ROM)', type: 'text', placeholder: 'Flexion 0-120°, Extension 0°' },
      { id: 'fractureClassification', label: 'Fracture Type / Classification', type: 'select', options: ['None (Soft tissue / Osteoarthritis)', 'Closed Simple Fracture', 'Comminuted Fracture', 'Compound Open Grade I', 'Compound Open Grade II/III'] },
      { id: 'weightBearing', label: 'Weight-Bearing Status', type: 'select', options: ['Full Weight Bearing (FWB)', 'Partial Weight Bearing (PWB)', 'Non Weight Bearing (NWB)', 'Touchdown Weight Bearing'] },
      { id: 'xrayFindings', label: 'X-Ray / Scan Interpretation', type: 'text', placeholder: 'Joint space narrowing, subchondral sclerosis' },
    ],
  },
  PAEDIATRICS: {
    specialtyKey: 'PAEDIATRICS',
    title: 'Paediatric Growth & Development',
    iconName: 'Baby',
    color: '#06B6D4',
    fields: [
      { id: 'birthWeight', label: 'Birth Weight', type: 'text', placeholder: '3.1', unit: 'kg' },
      { id: 'currentWeight', label: 'Current Weight', type: 'text', placeholder: '12.4', unit: 'kg' },
      { id: 'heightLength', label: 'Height / Length', type: 'text', placeholder: '88', unit: 'cm' },
      { id: 'immunizationStatus', label: 'Immunization Schedule', type: 'select', options: ['Up-to-date as per National Schedule', 'Delayed vaccines pending', 'Special booster advised'] },
      { id: 'milestones', label: 'Developmental Milestones', type: 'select', options: ['Age-appropriate', 'Mild gross motor delay', 'Speech delay', 'Global developmental delay'] },
      { id: 'dietHistory', label: 'Nutrition & Weaning', type: 'text', placeholder: 'Breastfed, complementary solids started' },
    ],
  },
  GYNAECOLOGY: {
    specialtyKey: 'GYNAECOLOGY',
    title: 'Obstetrics & Gynaecological Record',
    iconName: 'Flower2',
    color: '#EC4899',
    fields: [
      { id: 'obstetricScore', label: 'Obstetric Score (G_ P_ L_ A_)', type: 'text', placeholder: 'G2 P1 L1 A0' },
      { id: 'lmpDate', label: 'LMP (Last Menstrual Period)', type: 'text', placeholder: 'YYYY-MM-DD' },
      { id: 'gestationalAge', label: 'Gestational Age', type: 'text', placeholder: '28 weeks 3 days' },
      { id: 'fetalHeartRate', label: 'Fetal Heart Rate (FHR)', type: 'number', placeholder: '142', unit: 'bpm' },
      { id: 'antenatalRisk', label: 'High-Risk Pregnancy Flag', type: 'select', options: ['Low Risk / Normal Antenatal', 'Gestational Diabetes Mellitus (GDM)', 'Pregnancy-Induced Hypertension (PIH)', 'Previous LSCS', 'Rh Negative'] },
      { id: 'usgFindings', label: 'Obstetric USG Impression', type: 'text', placeholder: 'Single live intrauterine fetus, cephalic, adequate liquor' },
    ],
  },
  PULMONOLOGY: {
    specialtyKey: 'PULMONOLOGY',
    title: 'Pulmonary Assessment',
    iconName: 'Wind',
    color: '#0EA5E9',
    fields: [
      { id: 'spo2RoomAir', label: 'SpO2 on Room Air', type: 'number', placeholder: '97', unit: '%' },
      { id: 'smokingStatus', label: 'Smoking History', type: 'select', options: ['Non-smoker', 'Ex-smoker (> 1 yr)', 'Current smoker (< 10 pack-yrs)', 'Heavy smoker (> 10 pack-yrs)'] },
      { id: 'chestAuscultation', label: 'Chest Auscultation Findings', type: 'text', placeholder: 'Bilateral vesicular breath sounds, expiratory wheeze in right lower zone' },
      { id: 'pefr', label: 'Peak Expiratory Flow (PEFR)', type: 'number', placeholder: '420', unit: 'L/min' },
      { id: 'cxrImpression', label: 'Chest X-Ray / CT Thorax', type: 'text', placeholder: 'No active parenchymal lesion, clear costophrenic angles' },
    ],
  },
  NEPHROLOGY: {
    specialtyKey: 'NEPHROLOGY',
    title: 'Renal & Fluid Balance Assessment',
    iconName: 'Droplet',
    color: '#6366F1',
    fields: [
      { id: 'serumCreatinine', label: 'Serum Creatinine', type: 'text', placeholder: '1.2', unit: 'mg/dL' },
      { id: 'egfr', label: 'Estimated GFR (eGFR)', type: 'text', placeholder: '75', unit: 'mL/min/1.73m²' },
      { id: 'ckdStage', label: 'CKD Staging', type: 'select', options: ['Normal / Stage 1 (eGFR > 90)', 'Stage 2 (eGFR 60-89)', 'Stage 3a/b (eGFR 30-59)', 'Stage 4 (eGFR 15-29)', 'Stage 5 / ESRD (eGFR < 15)'] },
      { id: 'edema', label: 'Pedal / Facial Edema', type: 'select', options: ['Absent', 'Trace (+) pedal', 'Moderate (++) bilateral pitting', 'Severe (+++) with anasarca'] },
      { id: 'dialysisStatus', label: 'Renal Replacement Therapy', type: 'select', options: ['Not on dialysis (Conservative)', 'Hemodialysis (Twice weekly)', 'Hemodialysis (Thrice weekly)', 'Peritoneal Dialysis (CAPD)'] },
    ],
  },
  GENERAL_MEDICINE: {
    specialtyKey: 'GENERAL_MEDICINE',
    title: 'Internal Medicine Systemic Review',
    iconName: 'Stethoscope',
    color: '#10B981',
    fields: [
      { id: 'systemicReview', label: 'Systemic Examination (CVS, RS, PA, CNS)', type: 'multiline', placeholder: 'CVS: S1 S2 heard. RS: NVBS. P/A: Soft, non-tender. CNS: Conscious, oriented.' },
      { id: 'chronicIllness', label: 'Comorbidities / Chronic Illness Profile', type: 'text', placeholder: 'Type 2 Diabetes Mellitus, Hypertension, Dyslipidemia' },
      { id: 'dietLifestyle', label: 'Dietary & Lifestyle Advice', type: 'text', placeholder: 'Low salt, diabetic diet, daily 30-min walking' },
    ],
  },
};

export function getSpecialtyTemplate(specialization?: string): SpecialtyTemplate {
  if (!specialization) return SPECIALTY_TEMPLATES.GENERAL_MEDICINE;
  const normalized = specialization.toUpperCase().replace(/\s+/g, '_');
  for (const [key, template] of Object.entries(SPECIALTY_TEMPLATES)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return template;
    }
  }
  return {
    ...SPECIALTY_TEMPLATES.GENERAL_MEDICINE,
    title: `${specialization} Clinical Assessment`,
  };
}
