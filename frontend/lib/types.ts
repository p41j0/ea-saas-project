// Tipe bersama untuk entity EA yang dipakai katalog publik, halaman detail,
// dan (jika relevan) dashboard/admin. Satu sumber definisi agar tidak duplikasi.

export interface EA {
  id: string;
  name: string;
  slug: string;
  description: string;
  short_description?: string;
  price: number;
  currency: string;
  ea_score: number;
  risk_grade: string;
  is_featured: boolean;
  tags: string[];
  version: string;
  preview_image_url?: string | null;
  is_active: boolean;
}
