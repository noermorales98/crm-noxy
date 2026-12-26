import type { WeekSlot } from "@/src/lib/booking-hours";

export type Schedule = {
  id: string;
  name: string;
  timezone: string;
  slots: WeekSlot[];
  appointmentTypes?: { id: string; name: string; isActive: boolean }[];
};

export type AppointmentTypeRow = {
  id: string;
  name: string;
  slug: string;
  color: string;
  isActive: boolean;
  duration: number;
  description?: string | null;
  location?: string | null;
  scheduleId: string;
  schedule?: { name: string } | null;
  companyId?: string | null;
  company?: { name: string } | null;
  bufferAfter: number;
  maxAdvanceDays: number;
  _count?: { appointments?: number; forms?: number };
};

export type MailCompany = { id: string; name: string; smtpHost?: string | null };

export type BlockedRow = { id: string; title?: string | null; start: string; end: string };
export type ExtraRow = { id: string; title?: string | null; date: string; startTime: string; endTime: string };
export type SpecialDates = { timezone: string; blocked: BlockedRow[]; extras: ExtraRow[] };
