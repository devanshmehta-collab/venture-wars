import type { Industry } from '../types';
export interface IndustryMeta {
  id: Industry; label: string; mult: number; par: number; capex: number; emerging: boolean; opt: number;
  /** sensitivity to economy phases: demand beta, rate beta */
  beta: number; rateBeta: number; color: string; icon: string;
}
const I = (id: Industry, label: string, mult: number, par: number, capex: number, emerging: boolean, opt: number, beta: number, rateBeta: number, color: string): IndustryMeta =>
  ({ id, label, mult, par, capex, emerging, opt, beta, rateBeta, color, icon: id });
export const INDUSTRIES: Record<Industry, IndustryMeta> = {
  luxury: I('luxury', 'Luxury & Fashion', 3.2, 0.62, 0.03, false, 250, 0.4, 0.2, '#C6A66B'),
  d2c: I('d2c', 'D2C Brands', 2.2, 0.48, 0.02, false, 200, 1.0, 0.4, '#D98F6B'),
  electronics: I('electronics', 'Consumer Electronics', 1.5, 0.3, 0.03, false, 200, 1.0, 0.5, '#6BA3D9'),
  food: I('food', 'Food & Beverages', 1.6, 0.4, 0.04, false, 180, 0.6, 0.4, '#D9B36B'),
  ai: I('ai', 'Artificial Intelligence', 8, 0.68, 0.02, true, 450, 1.2, 0.9, '#9B8CE0'),
  saas: I('saas', 'SaaS', 6, 0.78, 0.01, false, 350, 0.9, 0.9, '#6BC9D9'),
  health: I('health', 'Healthcare', 3.4, 0.55, 0.04, true, 300, 0.3, 0.5, '#6BD9A8'),
  fintech: I('fintech', 'Fintech', 5, 0.55, 0.01, false, 320, 0.9, 1.0, '#8CE06B'),
  realestate: I('realestate', 'Real Estate', 1.8, 0.35, 0.08, false, 300, 0.9, 1.5, '#B0A08C'),
  ev: I('ev', 'Electric Vehicles', 3, 0.2, 0.09, true, 400, 0.9, 1.1, '#6BD9D0'),
  logistics: I('logistics', 'Logistics', 1.3, 0.22, 0.06, false, 200, 0.8, 0.6, '#A0A8B8'),
  edu: I('edu', 'Education', 3, 0.6, 0.02, false, 220, 0.5, 0.4, '#D9D06B'),
  gaming: I('gaming', 'Gaming', 3.5, 0.65, 0.01, true, 300, 0.7, 0.6, '#E06BAE'),
  pet: I('pet', 'Pet Care', 2.2, 0.45, 0.03, false, 180, 0.5, 0.3, '#E0A06B'),
  mfg: I('mfg', 'Manufacturing', 1.2, 0.28, 0.08, false, 160, 0.9, 0.8, '#8C98A8'),
  sustain: I('sustain', 'Sustainability', 2.6, 0.32, 0.07, true, 280, 0.5, 1.2, '#7BD96B'),
  travel: I('travel', 'Travel & Hospitality', 1.6, 0.45, 0.05, false, 200, 1.4, 0.7, '#6BB8E0'),
  qcom: I('qcom', 'Quick Commerce', 1.2, 0.2, 0.04, false, 200, 0.9, 0.5, '#E0D46B'),
  beauty: I('beauty', 'Beauty & Personal Care', 2.6, 0.58, 0.02, false, 200, 0.5, 0.3, '#E08CA8'),
  robotics: I('robotics', 'Robotics', 4.5, 0.4, 0.06, true, 450, 0.8, 0.9, '#C98CE0'),
};
export const INDUSTRY_LIST = Object.values(INDUSTRIES);
