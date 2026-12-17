import React, {useEffect, useState} from 'react';
import {isPages} from './deployment.js';
import {demoAccounts, demoPortal} from './demoPortal.js';

async function api(path, method = 'GET', data, signal) {
  if (isPages) {
    signal?.throwIfAborted();
    return demoPortal(path, method, data);
  }
  const response = await fetch('/api/portal' + path, {
    method, signal, headers: {'Content-Type': 'application/json', 'X-MedVerse-Portal': '1'},
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    if (response.status === 401 && path !== '/login' && path !== '/me') {
      window.dispatchEvent(new Event('medverse:session-ended'));
    }
    const error = new Error(typeof result?.detail === 'string' ? result.detail
      : response.status === 422 ? 'Check the fields and try again.' : 'The portal server is unavailable.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function Input({label, name, value, type = 'text', ...props}) {
  return <label className="portal-field">{label}
    <input name={name} type={type} defaultValue={value} required {...props}/>
  </label>;
}

function Text({label, name, value}) {
  return <label className="portal-field">{label}
    <textarea name={name} defaultValue={value} required maxLength={10000} rows={4}/>
  </label>;
}

function Check({label, name, checked}) {
  return <label className="portal-check"><input name={name} type="checkbox" defaultChecked={Boolean(checked)}/>{label}</label>;
}

function Form({children, button, onSave, reset = false}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setMessage('');
    try {
      await onSave(Object.fromEntries(new FormData(form)));
      if (reset) form.reset();
      setMessage('Saved.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <form className="portal-form" onSubmit={submit}>
    {children}
    <div className="portal-form-actions"><button type="submit" className="portal-primary" disabled={busy}>{busy ? 'Saving…' : button}</button>
      {message && <span role="status">{message}</span>}</div>
  </form>;
}

function PasswordForm({onChange}) {
  return <Form button="Save password" onSave={onChange} reset>
    <Input label="Current password" name="current" type="password" maxLength={128} autoComplete="current-password"/>
    <Input label="New password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password"/>
    <small>Use at least 12 characters.</small>
  </Form>;
}

function AccountList({accounts, user, changed}) {
  const [temporary, setTemporary] = useState(null);
  const [resetting, setResetting] = useState(null);
  return <section className="portal-card">
    <h2>Staff and student accounts</h2>
    <Form button="Create account" reset onSave={async data => {
      const result = await api('/accounts', 'POST', data);
      setTemporary({username: data.username, password: result.temporary_password});
      changed();
    }}>
      <Input label="Display name" name="name" maxLength={140}/>
      <Input label="Username" name="username" minLength={3} maxLength={48} pattern="[a-zA-Z0-9._\-]{3,48}" autoComplete="off"/>
      <label className="portal-field">Account type <select name="role"><option value="student">Student</option><option value="staff">Staff</option></select></label>
    </Form>
    {temporary && <div className="portal-notice" role="status">
      <p>Temporary password for <strong>{temporary.username}</strong></p>
      <code>{temporary.password}</code>
      <p>Share it directly with the account holder. They’ll choose a new password when they sign in.</p>
      <button onClick={() => setTemporary(null)}>Hide temporary password</button>
    </div>}
    <ul className="portal-account-list">
      {accounts.map(account => <li key={account.id}>
        <div><strong>{account.name}</strong><small>{account.username} · {account.role}</small></div>
        {user.id !== account.id && <button onClick={() => setResetting(resetting === account.id ? null : account.id)}>
          {resetting === account.id ? 'Cancel reset' : 'Reset password'}
        </button>}
        {resetting === account.id && <Form button="Generate temporary password" onSave={async () => {
          const result = await api('/accounts/' + account.id + '/reset', 'POST', {});
          setTemporary({username: account.username, password: result.temporary_password});
          setResetting(null);
        }}><p>This signs out the account holder’s active sessions.</p></Form>}
      </li>)}
    </ul>
  </section>;
}

function CourseForm({course, onSave}) {
  return <Form button={course ? 'Save course settings' : 'Create course'} onSave={data =>
    onSave({...data, published: Boolean(data.published)})}>
    <Input label="Course title" name="title" value={course?.title} maxLength={140}/>
    <Text label="Course description" name="description" value={course?.description}/>
    {course && <Check label="Publish to enrolled students" name="published" checked={course.published}/>}
  </Form>;
}

function LessonForm({lesson, onSave}) {
  return <Form button={lesson ? 'Save lesson' : 'Add lesson'} reset={!lesson} onSave={data =>
    onSave({...data, respiratory: Boolean(data.respiratory)})}>
    <Input label="Lesson title" name="title" value={lesson?.title} maxLength={140}/>
    <Text label="Lesson content" name="content" value={lesson?.content}/>
    <Check label="Include the guided respiratory simulation" name="respiratory" checked={lesson?.respiratory}/>
  </Form>;
}

function StaffCourse({course, accounts, changed, demo}) {
  const [tab, setTab] = useState('Content');
  const base = '/courses/' + course.id;
  function save(path, method = 'POST') {
    return async data => { await api(path, method, data); changed(); };
  }
  const students = accounts.filter(account => account.role === 'student' &&
    !course.enrollments.some(student => student.id === account.id));
  const unmarked = course.submissions.filter(item => item.points === null).length;
  return <>
    <div className="portal-tabs" aria-label="Staff course tools">
      {['Content', 'Students', 'Marking', 'Settings'].map(label =>
        <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>
          {label === 'Marking' && unmarked ? 'Marking (' + unmarked + ')' : label}
        </button>)}
    </div>
    {tab === 'Content' && <>
      <section className="portal-card">
        <h2>Lessons</h2>
        {course.lessons.map(lesson => <details key={lesson.id}><summary>{lesson.title}</summary>
          <LessonForm lesson={lesson} onSave={save('/lessons/' + lesson.id, 'PUT')}/>
        </details>)}
        <details open={!course.lessons.length || undefined}><summary>Add a lesson</summary>
          <LessonForm onSave={save(base + '/lessons')}/>
        </details>
      </section>
      <section className="portal-card">
        <h2>Assignments</h2>
        {course.assignments.map(item => <article key={item.id}>
          <h3>{item.title} <small>· {item.max_points} points</small></h3>
          <p className="portal-prose">{item.instructions}</p>
        </article>)}
        <details open={!course.assignments.length || undefined}><summary>Add an assignment</summary>
          <Form button="Add assignment" reset onSave={data =>
            save(base + '/assignments')({...data, max_points: Number(data.max_points)})}>
            <Input label="Assignment title" name="title" maxLength={140}/>
            <Text label="Instructions" name="instructions"/>
            <Input label="Maximum points" name="max_points" type="number" min={1} max={1000} value={10}/>
          </Form>
        </details>
      </section>
      <section className="portal-card">
        <h2>Announcements</h2>
        <Form button="Post announcement" reset onSave={save(base + '/announcements')}>
          <Text label="Announcement" name="message"/>
        </Form>
        {course.announcements.map(item => <p key={item.id} className="portal-prose">{item.message}</p>)}
      </section>
    </>}
    {tab === 'Students' && <section className="portal-card">
      <h2>Enrolled students</h2>
      {course.enrollments.length ? <ul>{course.enrollments.map(student =>
        <li key={student.id}>{student.name} ({student.username})</li>)}</ul> : <p>Enroll a student to share this course.</p>}
      {students.length ? <Form button="Enroll student" onSave={data =>
        save(base + '/enrollments')({student_id: Number(data.student_id)})}>
        <label className="portal-field">Student <select name="student_id" aria-label="Student" required defaultValue="">
          <option value="" disabled>Select a student</option>
          {students.map(student => <option key={student.id} value={student.id}>{student.name} ({student.username})</option>)}
        </select></label>
      </Form> : <p>{demo ? 'All sample students are enrolled.' : 'Create student accounts from Accounts.'}</p>}
    </section>}
    {tab === 'Marking' && <section className="portal-card">
      <h2>Student submissions</h2>
      {!course.submissions.length && <p>Submitted assignments will appear here.</p>}
      {course.submissions.map(work => {
        const assignment = course.assignments.find(item => item.id === work.assignment_id);
        return <details key={work.id}>
          <summary>{work.name} · {assignment.title} · {work.points === null ? 'Needs marking' : work.points + '/' + assignment.max_points}</summary>
          <p className="portal-prose">{work.answer}</p>
          <Form button="Save mark and feedback" onSave={data => save('/submissions/' + work.id + '/mark', 'PUT')({
            points: Number(data.points), feedback: data.feedback,
          })}>
            <Input label="Points" name="points" type="number" min={0} max={assignment.max_points} value={work.points ?? ''}/>
            <Text label="Feedback to student" name="feedback" value={work.feedback || ''}/>
          </Form>
        </details>;
      })}
    </section>}
    {tab === 'Settings' && <section className="portal-card">
      <h2>Course settings</h2>
      <p>{course.published ? 'Published to enrolled students.' : 'Draft. Publish when the course is ready.'}</p>
      <CourseForm course={course} onSave={save(base, 'PUT')}/>
    </section>}
  </>;
}

function StudentCourse({course, openLesson, changed}) {
  const marked = course.submissions.filter(item => item.points !== null).length;
  return <>
    {!!course.announcements.length && <section className="portal-card">
      <h2>Announcements</h2>
      {course.announcements.map(item => <p key={item.id} className="portal-prose">{item.message}</p>)}
    </section>}
    <section className="portal-card">
      <h2>Lessons</h2>
      {course.lessons.length ? course.lessons.map(lesson => <details key={lesson.id}>
        <summary>{lesson.title}</summary><p className="portal-prose">{lesson.content}</p>
        {!!lesson.respiratory && <button onClick={openLesson}>Open respiratory lesson</button>}
      </details>) : <p>Lessons will appear here when staff add them.</p>}
    </section>
    <section className="portal-card">
      <h2>Assignments and grades</h2>
      <p>{course.submissions.length} of {course.assignments.length} submitted · {marked} marked</p>
      {course.assignments.map(assignment => {
        const work = course.submissions.find(item => item.assignment_id === assignment.id);
        return <details key={assignment.id}>
          <summary>{assignment.title} · {work ? work.points === null ? 'Awaiting marking'
            : work.points + '/' + assignment.max_points : 'To submit'}</summary>
          <p className="portal-prose">{assignment.instructions}</p>
          {work ? <>
            <h3>Your submission</h3><p className="portal-prose">{work.answer}</p>
            {work.points !== null && <><h3>Staff feedback</h3><p className="portal-prose">{work.feedback}</p></>}
          </> : <Form button="Submit assignment" onSave={async data => {
            await api('/assignments/' + assignment.id + '/submission', 'POST', data);
            changed();
          }}><Text label="Your answer" name="answer"/></Form>}
        </details>;
      })}
    </section>
  </>;
}

function Dashboard({user, openLesson}) {
  const [data, setData] = useState(null);
  const [choice, setChoice] = useState('courses');
  const [course, setCourse] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const isStaff = user.role === 'staff';
  const courseId = typeof choice === 'number' ? choice : null;
  const changed = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    api('/courses', 'GET', undefined, controller.signal).then(setData).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    if (courseId !== null) api('/courses/' + courseId, 'GET', undefined, controller.signal).then(setCourse).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [revision, courseId]);

  return <div className="portal-layout">
    <aside className="portal-sidebar">
      <button aria-pressed={choice === 'courses'} onClick={() => setChoice('courses')}>{isStaff ? 'Courses' : 'My courses'}</button>
      {isStaff && !user.demo && <button aria-pressed={choice === 'accounts'} onClick={() => setChoice('accounts')}>Accounts</button>}
      {data?.courses.map(item => <button key={item.id} aria-pressed={choice === item.id} onClick={() => setChoice(item.id)}>
        {item.title}{isStaff && !item.published && <small>Draft</small>}
      </button>)}
    </aside>
    <div>
      {error && <div className="portal-card" role="alert">{error} <button onClick={changed}>Retry</button></div>}
      {!data && !error && <p role="status">Loading courses…</p>}
      {data && choice === 'courses' && <section className="portal-card">
        <h2>{isStaff ? 'Courses' : 'My courses'}</h2>
        {data.courses.length ? <ul className="portal-course-list">{data.courses.map(item => <li key={item.id}>
          <button onClick={() => setChoice(item.id)}>{item.title}</button>
          <p>{item.description}</p>
        </li>)}</ul> : <p>{isStaff ? 'Create a course to start preparing teaching material.' : 'Your published courses will appear after staff enroll you.'}</p>}
        {isStaff && <details open={!data.courses.length || undefined}><summary>Create a course</summary>
          <CourseForm onSave={async payload => {
            const {id} = await api('/courses', 'POST', payload);
            setChoice(id);
            changed();
          }}/>
        </details>}
      </section>}
      {data && choice === 'accounts' && <AccountList accounts={data.accounts} user={user} changed={changed}/>}
      {data && courseId !== null && (course?.id === courseId ? <>
        <section className="portal-card"><h2>{course.title}</h2><p className="portal-prose">{course.description}</p></section>
        {isStaff ? <StaffCourse key={courseId} course={course} accounts={data.accounts} changed={changed} demo={user.demo}/>
          : <StudentCourse key={courseId} course={course} openLesson={openLesson} changed={changed}/>}
      </> : !error && <p role="status">Loading course…</p>)}
    </div>
  </div>;
}

function publicPortalUrl() {
  try {
    const url = new URL(import.meta.env.VITE_MEDVERSE_PORTAL_URL);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    return '';
  }
  return '';
}

function SignInLayout({children}) {
  return <main className="sign-in-page">
    <section className="sign-in-intro" aria-label="MedVerse">
      <p className="sign-in-brand">DWU <strong>MEDVERSE</strong></p>
      <h1>MedVerse learning portal</h1>
      <p>Open your courses, assignments, and virtual anatomy and clinical simulations.</p>
    </section>
    <section className="portal-card sign-in-card">{children}</section>
  </main>;
}

export default function RequireSignIn({children}) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    function expire() {
      setUser(null);
      setError('Your session has ended. Sign in to continue.');
    }
    window.addEventListener('medverse:session-ended', expire);
    api('/me', 'GET', undefined, controller.signal).then(setUser).catch(error => {
      if (!controller.signal.aborted && error.status !== 401) setError(error.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => {
      controller.abort();
      window.removeEventListener('medverse:session-ended', expire);
    };
  }, []);

  async function signOut() {
    setError('');
    try { await api('/logout', 'POST', {}); setUser(null); }
    catch (error) { setError(error.message); }
  }

  if (isPages && !loading && !user) {
    const url = publicPortalUrl();
    return <SignInLayout>
      <h2>Staff and student sign in</h2>
      <p>Choose a demo account. Changes stay in this browser, and the classroom uses fictional data.</p>
      {error && <p role="alert">{error}</p>}
      <div className="demo-access">
        {demoAccounts.map(account => <button key={account.role} className="demo-option" onClick={async () => {
          try { setUser(await api('/login', 'POST', {role: account.role})); setError(''); }
          catch (error) { setError(error.message); }
        }}>
          <strong>{account.role === 'staff' ? 'Sign in as demo staff' : 'Sign in as demo student'}</strong>
          <span>{account.role === 'staff' ? 'Prepare courses and mark sample assignments' : 'Open lessons and submit practice work'}</span>
        </button>)}
      </div>
      {url && <p><a href={url}>Go to school sign in</a></p>}
    </SignInLayout>;
  }

  if (user && !user.must_change) return <>
    {error && <p className="portal-notice" role="alert">{error}</p>}
    {children({user, setUser, signOut})}
  </>;

  return <SignInLayout>
    {loading && <p role="status">Checking your session…</p>}
    {error && <p className="portal-notice" role="alert">{error}</p>}
    {!loading && !user && <>
      <h2>Staff and student sign in</h2>
      <p>Use the MedVerse credentials provided by your school.</p>
      <Form button="Sign in" onSave={async data => { setUser(await api('/login', 'POST', data)); setError(''); }}>
        <Input label="Username" name="username" autoComplete="username" minLength={3} maxLength={48}/>
        <Input label="Password" name="password" type="password" autoComplete="current-password" maxLength={128}/>
      </Form>
    </>}
    {user && <>
      <h2>Set a new password</h2>
      <p>Change your temporary password to open your portal.</p>
      <PasswordForm onChange={async data => setUser(await api('/password', 'POST', data))}/>
      <button onClick={signOut}>Sign out</button>
    </>}
  </SignInLayout>;
}

export function PortalDashboard({user, setUser, openLesson, openTextbook}) {
  return <div className="portal">
    <div className="portal-top">
      <div><h1>{user.role === 'staff' ? 'Staff portal' : 'Student portal'}</h1><p>{user.name}</p></div>
      <button onClick={openTextbook}>Open living textbook</button>
    </div>
    <Dashboard user={user} openLesson={openLesson}/>
    {!user.demo && <details className="portal-card"><summary>Change password</summary>
      <PasswordForm onChange={async data => setUser(await api('/password', 'POST', data))}/>
    </details>}
  </div>;
}
