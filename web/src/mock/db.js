// Sample department used only by npm run dev. Nothing here is part of the FiveM build.

export const now = () => Math.floor(Date.now() / 1000);
export const HOUR = 3600;
export const DAY = 86400;

export const dayString = (offset = 0) => {
  const date = new Date(Date.now() + offset * DAY * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

let lastId = 1000;
export const nextId = () => ++lastId;
export const fail = (message) => { throw new Error(message); };

export const grades = [
  'Cadet', 'EMT', 'Paramedic', 'Senior Paramedic', 'Junior Doctor', 'Doctor', 'Senior Doctor', 'Surgeon',
  'Senior Surgeon', 'Assistant Superintendent', 'Medical Superintendent', 'Chief Medical Superintendent',
].map((label, grade) => ({ grade, name: grade === 11 ? 'boss' : `grade_${grade}`, label }));

const person = (id, name, callsign, grade, extra) => ({ id, name, callsign, grade, rank: grades[grade].label, online: false, status: null, cadet: grade === 0, ...extra });

export const ME = 1;
export const staff = [
  person(1, 'Drchopper Ranger', 'M-01', 11, { online: true, status: null }),
  person(2, 'Arul Selvan', 'M-02', 10, { online: true, status: 'er_duty' }),
  person(3, 'Meena Krish', 'M-07', 8, { online: true, status: 'available' }),
  person(4, 'Vikram Raj', 'M-11', 6, { online: true, status: 'scouting' }),
  person(5, 'Divya Bala', 'M-12', 5, { online: true, status: 'er_duty' }),
  person(6, 'Karthik Mani', 'M-15', 3, { online: true, status: 'scouting' }),
  person(7, 'Priya Nathan', 'M-18', 2, { online: true, status: 'scouting' }),
  person(8, 'Sanjay Kumar', 'M-21', 1, { online: true, status: 'break' }),
  person(9, 'Nila Suresh', null, 0),
  person(10, 'Rahul Dev', null, 0),
  person(11, 'Ajay Varma', 'M-09', 7),
];

export const find = (id) => staff.find((member) => member.id === Number(id)) || fail('That staff member is no longer in the department.');
export const ref = (id) => {
  const { name, callsign, grade, rank } = find(id);
  return { id: Number(id), name, callsign, grade, rank };
};

export const unread = { notifications: 0, mail: 0 };
