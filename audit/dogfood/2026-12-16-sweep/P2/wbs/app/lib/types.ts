export type TaskStatus = 'todo' | 'doing' | 'review' | 'done';

export type Task = {
  id: string;
  parentId: string | null;
  wbs: string;
  name: string;
  team: string;
  owner: string | null; // person id
  ownerName: string | null;
  status: TaskStatus;
  start: string | null; // YYYY-MM-DD
  due: string | null; // YYYY-MM-DDTHH:mm
  estimate: number | null; // hours
  tags: string[];
  description: string;
  sprint: number;
};

export type Person = { id: string; name: string; team: string };
