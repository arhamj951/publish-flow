export type Role = 'author' | 'reviewer' | 'publisher';
export interface Person { id: string; name: string; role: Role }

export const PEOPLE: Person[] = [
  { id: 'sara', name: 'Sara', role: 'author' },
  { id: 'omar', name: 'Omar', role: 'reviewer' },
  { id: 'lina', name: 'Lina', role: 'reviewer' },
  { id: 'nadia', name: 'Nadia', role: 'publisher' },
];
export const person = (id: string) => PEOPLE.find((p) => p.id === id);
export const nameOf = (id: string) => person(id)?.name ?? id;
export const idsWithRole = (role: Role) => PEOPLE.filter((p) => p.role === role).map((p) => p.id);
export const listNames = (ids: string[]) => {
  const names = ids.map(nameOf);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
};
