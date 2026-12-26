/** Tarea tal como la devuelve `/api/tasks`. */
export type TaskRow = {
  id: string;
  title: string;
  description?: string | null;
  isCompleted: boolean;
  dueDate?: string | null;
  createdAt: string;
  updatedAt?: string;
  assignedTo?: { name: string | null; email: string } | null;
  deal?: { id: string; title: string } | null;
  project?: { id: string; name: string } | null;
  company?: { id: string; name: string } | null;
  form?: { id: string; name: string } | null;
  appointment?: { id: string; startTime: string; guestName: string; title: string | null } | null;
  contact?: { id: string; firstName: string; lastName?: string | null } | null;
};
