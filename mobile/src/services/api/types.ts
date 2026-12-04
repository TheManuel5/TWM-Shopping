export interface CredentialProtection {
  algorithm: string;
  cost: number;
  format: string;
  valueExposed: boolean;
}

export interface UserProfile {
  rut: string;
  run: string;
  nombre: string;
  fechaNacimiento?: string | null;
  role: string;
  canBuy: boolean;
  canSell: boolean;
  canAdmin: boolean;
  active: boolean;
  email: string;
  telefono: string;
  direccion: string;
  credentialProtection?: CredentialProtection | null;
}

export interface LoginPayload {
  rut: string;
  password: string;
  remember?: boolean;
}

export interface RegisterAddressPayload {
  street: string;
  number: number;
  communeId: number;
}

export interface RegisterPayload {
  rut: string;
  nombre: string;
  email: string;
  password: string;
  telefono: string;
  direccion: string;
  fechaNacimiento: string;
  rol: 'cliente' | 'vendedor';
  address: RegisterAddressPayload;
}

export interface ChangePasswordPayload {
  current: string;
  next: string;
}

export interface GeoRegion {
  id: number;
  nombre: string;
}

export interface GeoProvince {
  id: number;
  nombre: string;
  id_region: number;
  region_id?: number;
}

export interface GeoCommune {
  id: number;
  nombre: string;
  id_provincia: number;
  provincia_id?: number;
}

export interface GeographyCollection {
  regions: GeoRegion[];
  provinces: GeoProvince[];
  communes: GeoCommune[];
}
