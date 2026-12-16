const sessionKey = 'medverse.demo.session.v1';
const dataKey = 'medverse.demo.classroom.v1';

export const demoAccounts = [
  {id: 101, name: 'Demo Lecturer', username: 'demo-staff', role: 'staff', demo: true},
  {id: 102, name: 'Demo Student', username: 'demo-student', role: 'student', demo: true},
];
const sampleStudent = {id: 103, name: 'Sample Student', username: 'sample-student', role: 'student'};

const seed = {
  nextId: 10,
  courses: [{
    id: 1, title: 'Respiratory Skills', description: 'Practice respiratory assessment using a fictional bedside case.',
    published: true,
    enrollments: [demoAccounts[1]],
    announcements: [{id: 1, message: 'Start with the guided respiratory lesson, then explain your reasoning.'}],
    lessons: [{id: 1, title: 'Airway anatomy and breathing',
      content: 'Trace air through the trachea and bronchi. Observe how the lungs expand and recoil.', respiratory: true}],
    assignments: [
      {id: 1, title: 'Case reasoning', instructions: 'Explain which observations support escalating the fictional case.', max_points: 10},
      {id: 2, title: 'Trace the airway', instructions: 'Describe where air travels during inhalation.', max_points: 5},
    ],
    submissions: [{id: 1, assignment_id: 1, student_id: 102,
      name: 'Demo Student', username: 'demo-student',
      answer: 'The patient says their breathing is worsening. I would report that and the synthetic observations to the supervising clinician.',
      points: null, feedback: null}],
  }],
};

let memoryData = structuredClone(seed);
let memorySession = '';

function readData() {
  try {
    const saved = JSON.parse(localStorage.getItem(dataKey));
    if (Array.isArray(saved?.courses) && Number.isSafeInteger(saved.nextId)) return saved;
  } catch {
    // Private browsing can disable storage.
  }
  return memoryData;
}

function saveData(state) {
  memoryData = state;
  try { localStorage.setItem(dataKey, JSON.stringify(state)); } catch { /* Keep changes in memory. */ }
}

function setSession(role) {
  memorySession = role;
  try { sessionStorage.setItem(sessionKey, role); } catch { /* Keep the demo session in memory. */ }
}

function getSession() {
  try { return sessionStorage.getItem(sessionKey) || memorySession; }
  catch { return memorySession; }
}

function fail(message, status = 404) {
  throw Object.assign(new Error(message), {status});
}

export function demoPortal(path, method, input) {
  if (path === '/login' && method === 'POST') {
    const user = demoAccounts.find(account => account.role === input.role);
    if (!user) fail('Choose a demo role.', 400);
    setSession(user.role);
    return user;
  }
  if (path === '/logout' && method === 'POST') {
    setSession('');
    return {ok: true};
  }
  const user = demoAccounts.find(account => account.role === getSession());
  if (!user) fail('Choose a demo account to continue.', 401);
  if (path === '/me' && method === 'GET') return user;

  const state = readData();
  const staff = user.role === 'staff';
  const courseList = staff ? state.courses : state.courses.filter(course =>
    course.published && course.enrollments.some(student => student.id === user.id));

  if (path === '/courses' && method === 'GET') {
    return {courses: courseList.map(({id, title, description, published}) => ({id, title, description, published})),
      ...(staff ? {accounts: [...demoAccounts, sampleStudent]} : {})};
  }

  function save(id) {
    saveData(state);
    return {id};
  }

  if (path === '/courses' && method === 'POST' && staff) {
    const id = state.nextId++;
    state.courses.unshift({id, ...input, enrollments: [], lessons: [], assignments: [], announcements: [], submissions: []});
    return save(id);
  }

  const [, collection, rawId, action] = path.split('/');
  const id = Number(rawId);
  if (collection === 'courses') {
    const course = courseList.find(item => item.id === id);
    if (!course) fail('Course unavailable.');
    if (!action && method === 'GET') {
      if (staff) return course;
      const {enrollments, submissions, ...content} = course;
      return {...content, submissions: submissions.filter(work => work.student_id === user.id)};
    }
    if (!staff) fail('Staff access is required.', 403);
    if (!action && method === 'PUT') {
      Object.assign(course, input);
      return save(id);
    }
    if (action === 'enrollments' && method === 'POST') {
      const student = [demoAccounts[1], sampleStudent].find(item => item.id === input.student_id);
      if (!student) fail('Student unavailable.');
      if (!course.enrollments.some(item => item.id === student.id)) course.enrollments.push(student);
      return save(id);
    }
    if (method === 'POST' && ['lessons', 'assignments', 'announcements'].includes(action)) {
      const item = {id: state.nextId++, ...input};
      if (action === 'announcements') course.announcements.unshift(item);
      else course[action].push(item);
      return save(item.id);
    }
  }
  if (collection === 'lessons' && staff && method === 'PUT') {
    const lesson = state.courses.flatMap(course => course.lessons).find(item => item.id === id);
    if (!lesson) fail('Lesson unavailable.');
    Object.assign(lesson, input);
    return save(id);
  }
  if (collection === 'assignments' && action === 'submission' && !staff && method === 'POST') {
    const course = courseList.find(item => item.assignments.some(assignment => assignment.id === id));
    if (!course) fail('Assignment unavailable.');
    if (course.submissions.some(work => work.assignment_id === id && work.student_id === user.id)) {
      fail('This assignment already has a submission.', 409);
    }
    const work = {id: state.nextId++, assignment_id: id, student_id: user.id, name: user.name,
      username: user.username, answer: input.answer, points: null, feedback: null};
    course.submissions.unshift(work);
    return save(work.id);
  }
  if (collection === 'submissions' && action === 'mark' && staff && method === 'PUT') {
    const course = state.courses.find(item => item.submissions.some(work => work.id === id));
    if (!course) fail('Submission unavailable.');
    const work = course.submissions.find(item => item.id === id);
    const assignment = course.assignments.find(item => item.id === work.assignment_id);
    if (!Number.isInteger(input.points) || input.points < 0 || input.points > assignment.max_points) {
      fail('Check the assignment’s maximum points.', 422);
    }
    Object.assign(work, input);
    return save(id);
  }
  fail('This action is unavailable in the demo.');
}
