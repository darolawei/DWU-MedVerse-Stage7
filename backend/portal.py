import hashlib
import os
import secrets
import sqlite3
import time
from contextlib import closing
from getpass import getpass
from pathlib import Path
from threading import BoundedSemaphore
from typing import Annotated, Literal

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, StringConstraints

ROOT = Path(__file__).resolve().parent
SESSION_SECONDS = 8 * 60 * 60
COOKIE = "medverse_portal"
COOKIE_PATH = "/api"
OLD_COOKIE_PATH = "/api/portal"
HASH_SLOTS = BoundedSemaphore(2)

Username = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[a-zA-Z0-9._-]{3,48}$")]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=140)]
Body = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10000)]
Password = Annotated[str, StringConstraints(min_length=12, max_length=128)]


def connection():
    path = Path(os.getenv("MEDVERSE_PORTAL_DB") or ROOT / "portal.sqlite3")
    db = sqlite3.connect(path, timeout=10, check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def initialize_portal():
    with closing(connection()) as db:
        db.executescript((ROOT / "portal_schema.sql").read_text(encoding="utf8"))


def database():
    with closing(connection()) as db:
        yield db


def require_portal_header(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    if request.method != "GET" and request.headers.get("x-medverse-portal") != "1":
        raise HTTPException(403, "Open the MedVerse portal to submit this action.")


router = APIRouter(prefix="/api/portal", dependencies=[Depends(require_portal_header)])
DB = Annotated[sqlite3.Connection, Depends(database)]


def password_digest(password, salt):
    if not HASH_SLOTS.acquire(blocking=False):
        raise HTTPException(429, "Sign-in is busy. Try again shortly.")
    try:
        return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64*1024*1024).hex()
    finally:
        HASH_SLOTS.release()


def seal(password):
    salt = secrets.token_bytes(16)
    return salt.hex() + ":" + password_digest(password, salt)


def matches(password, stored):
    salt, digest = stored.split(":") if stored else ("00" * 16, "00" * 64)
    return secrets.compare_digest(password_digest(password, bytes.fromhex(salt)), digest)


def session_key(request):
    token = request.cookies.get(COOKIE, "")
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(request: Request, db: DB):
    row = db.execute(
        """SELECT u.*, s.expires AS session_expires FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.token = ? AND s.expires > ?""",
        (session_key(request), int(time.time())),
    ).fetchone()
    if row is None:
        raise HTTPException(401, "Sign in to continue.")
    return row


User = Annotated[sqlite3.Row, Depends(current_user)]


def require_active_user(user: User):
    if user["must_change"]:
        raise HTTPException(403, "Change your temporary password to continue.")
    return user


def staff_only(user: User):
    if user["must_change"] or user["role"] != "staff":
        raise HTTPException(403, "Staff access is required.")
    return user


def student_only(user: User):
    if user["must_change"] or user["role"] != "student":
        raise HTTPException(403, "Student access is required.")
    return user


Staff = Annotated[sqlite3.Row, Depends(staff_only)]
Student = Annotated[sqlite3.Row, Depends(student_only)]


def profile(row):
    return {key: row[key] for key in ("id", "username", "name", "role", "must_change")}


def set_session_cookie(request, response, token, seconds):
    secure = request.url.scheme == "https" or os.getenv("MEDVERSE_PORTAL_SECURE_COOKIE") == "1"
    response.delete_cookie(COOKIE, path=OLD_COOKIE_PATH, secure=secure, httponly=True, samesite="strict")
    response.set_cookie(COOKIE, token, max_age=seconds, httponly=True, secure=secure,
                        samesite="strict", path=COOKIE_PATH)


def login_cookie(request, response, db, user_id):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE expires <= ? OR token = ?", (now, session_key(request)))
    db.execute("INSERT INTO sessions VALUES (?, ?, ?)",
               (hashlib.sha256(token.encode()).hexdigest(), user_id, now + SESSION_SECONDS))
    set_session_cookie(request, response, token, SESSION_SECONDS)


class Login(BaseModel):
    username: Username
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class Account(BaseModel):
    username: Username
    name: Title
    role: Literal["staff", "student"]


class ChangePassword(BaseModel):
    current: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    password: Password


def add_account(db, account, password, must_change):
    try:
        account_id = db.execute(
            "INSERT INTO users(username,name,role,password,must_change) VALUES (?,?,?,?,?)",
            (account.username, account.name, account.role, seal(password), must_change),
        ).lastrowid
    except sqlite3.IntegrityError as exc:
        raise HTTPException(409, "That username is already in use.") from exc
    return account_id


@router.post("/login")
def login(data: Login, request: Request, response: Response, db: DB):
    client = hashlib.sha256((request.client.host if request.client else "unknown").encode()).hexdigest()
    window = int(time.time()) // 900
    with db:
        db.execute("DELETE FROM login_attempts WHERE window < ?", (window,))
        hits = db.execute("""INSERT INTO login_attempts VALUES (?, ?, 1)
            ON CONFLICT(client) DO UPDATE SET attempts = attempts + 1 RETURNING attempts""",
            (client, window)).fetchone()[0]
    if hits > 40:
        raise HTTPException(429, "Too many sign-in attempts. Try again in 15 minutes.")
    row = db.execute("SELECT * FROM users WHERE username = ?", (data.username,)).fetchone()
    if not matches(data.password, row["password"] if row else None) or row is None:
        raise HTTPException(401, "The username or password is incorrect.")
    with db:
        db.execute("BEGIN IMMEDIATE")
        current = db.execute("SELECT password FROM users WHERE id = ?", (row["id"],)).fetchone()
        if not secrets.compare_digest(row["password"], current["password"]):
            raise HTTPException(401, "The username or password is incorrect.")
        db.execute("UPDATE login_attempts SET attempts = MAX(attempts - 1, 0) WHERE client = ?", (client,))
        login_cookie(request, response, db, row["id"])
    return profile(row)


@router.get("/me")
def me(request: Request, response: Response, user: User):
    remaining = max(0, user["session_expires"] - int(time.time()))
    set_session_cookie(request, response, request.cookies[COOKIE], remaining)
    return profile(user)


@router.post("/logout")
def logout(request: Request, response: Response, db: DB):
    with db:
        db.execute("DELETE FROM sessions WHERE token = ?", (session_key(request),))
    response.delete_cookie(COOKIE, path=COOKIE_PATH)
    response.delete_cookie(COOKIE, path=OLD_COOKIE_PATH)
    return {"ok": True}


@router.post("/password")
def change_password(data: ChangePassword, request: Request, response: Response, db: DB, user: User):
    if data.current == data.password or not matches(data.current, user["password"]):
        raise HTTPException(400, "Check your current password and choose a different new password.")
    new_hash = seal(data.password)
    with db:
        result = db.execute("UPDATE users SET password = ?, must_change = 0 WHERE id = ? AND password = ?",
                            (new_hash, user["id"], user["password"]))
        if not result.rowcount:
            raise HTTPException(409, "The password changed. Sign in again.")
        db.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
        login_cookie(request, response, db, user["id"])
    return {**profile(user), "must_change": 0}


@router.post("/accounts")
def create_account(data: Account, db: DB, staff: Staff):
    password = secrets.token_urlsafe(18)
    with db:
        account_id = add_account(db, data, password, True)
    return {"id": account_id, "temporary_password": password}


@router.post("/accounts/{account_id}/reset")
def reset_account(account_id: int, db: DB, staff: Staff):
    if staff["id"] == account_id:
        raise HTTPException(400, "Use Change password for your own account.")
    password = secrets.token_urlsafe(18)
    with db:
        result = db.execute("UPDATE users SET password = ?, must_change = 1 WHERE id = ?", (seal(password), account_id))
        if not result.rowcount:
            raise HTTPException(404, "Account unavailable.")
        db.execute("DELETE FROM sessions WHERE user_id = ?", (account_id,))
    return {"temporary_password": password}


def rows(db, query, *params):
    return [dict(row) for row in db.execute(query, params)]


@router.get("/courses")
def courses(db: DB, user: User):
    if user["must_change"]:
        raise HTTPException(403, "Change your temporary password to continue.")
    if user["role"] == "staff":
        return {"courses": rows(db, "SELECT * FROM courses ORDER BY id DESC"),
                "accounts": rows(db, "SELECT id,username,name,role FROM users ORDER BY name")}
    return {"courses": rows(db, """SELECT c.* FROM courses c JOIN enrollments e ON e.course_id = c.id
                       WHERE c.published = 1 AND e.student_id = ? ORDER BY c.id DESC""", user["id"])}


class Course(BaseModel):
    title: Title
    description: Body
    published: bool = False


class Lesson(BaseModel):
    title: Title
    content: Body
    respiratory: bool = False


class Assignment(BaseModel):
    title: Title
    instructions: Body
    max_points: Annotated[int, Field(ge=1, le=1000)]


class Enrollment(BaseModel):
    student_id: int


class Announcement(BaseModel):
    message: Body


class Submission(BaseModel):
    answer: Body


class Mark(BaseModel):
    points: Annotated[int, Field(ge=0, le=1000)]
    feedback: Body


def course_for(db, course_id, user):
    course = db.execute("SELECT * FROM courses WHERE id = ?", (course_id,)).fetchone()
    if course is None or (user and user["role"] == "student" and (
        not course["published"] or not db.execute(
            "SELECT 1 FROM enrollments WHERE course_id=? AND student_id=?", (course_id, user["id"])
        ).fetchone()
    )):
        raise HTTPException(404, "Course unavailable.")
    return dict(course)


@router.get("/courses/{course_id}")
def course_details(course_id: int, db: DB, user: User):
    if user["must_change"]:
        raise HTTPException(403, "Change your temporary password to continue.")
    course = course_for(db, course_id, user)
    course["lessons"] = rows(db, "SELECT * FROM lessons WHERE course_id = ? ORDER BY id", course_id)
    course["assignments"] = rows(db, "SELECT * FROM assignments WHERE course_id = ? ORDER BY id", course_id)
    course["announcements"] = rows(db, "SELECT * FROM announcements WHERE course_id = ? ORDER BY id DESC", course_id)
    query = """SELECT s.*, u.name, u.username, m.points, m.feedback FROM submissions s
               JOIN assignments a ON a.id = s.assignment_id JOIN users u ON u.id = s.student_id
               LEFT JOIN marks m ON m.submission_id = s.id WHERE a.course_id = ?"""
    if user["role"] == "staff":
        course["submissions"] = rows(db, query + " ORDER BY s.id DESC", course_id)
        course["enrollments"] = rows(db, """SELECT u.id,u.username,u.name FROM enrollments e
            JOIN users u ON u.id = e.student_id WHERE e.course_id = ? ORDER BY u.name""", course_id)
    else:
        course["submissions"] = rows(db, query + " AND s.student_id = ?", course_id, user["id"])
    return course


@router.post("/courses")
def create_course(data: Course, db: DB, staff: Staff):
    with db:
        course_id = db.execute("INSERT INTO courses(title,description,published) VALUES (?,?,?)",
                               (data.title, data.description, data.published)).lastrowid
    return {"id": course_id}


@router.put("/courses/{course_id}")
def update_course(course_id: int, data: Course, db: DB, staff: Staff):
    with db:
        result = db.execute("UPDATE courses SET title=?,description=?,published=? WHERE id=?",
                            (data.title, data.description, data.published, course_id))
        if not result.rowcount:
            raise HTTPException(404, "Course unavailable.")
    return {"id": course_id}


@router.post("/courses/{course_id}/enrollments")
def enroll(course_id: int, data: Enrollment, db: DB, staff: Staff):
    course_for(db, course_id, None)
    if not db.execute("SELECT 1 FROM users WHERE id=? AND role='student'", (data.student_id,)).fetchone():
        raise HTTPException(404, "Student account unavailable.")
    with db:
        db.execute("INSERT OR IGNORE INTO enrollments VALUES (?,?)", (course_id, data.student_id))
    return {"ok": True}


@router.post("/courses/{course_id}/lessons")
def create_lesson(course_id: int, data: Lesson, db: DB, staff: Staff):
    course_for(db, course_id, None)
    with db:
        lesson_id = db.execute("INSERT INTO lessons(course_id,title,content,respiratory) VALUES (?,?,?,?)",
                               (course_id, data.title, data.content, data.respiratory)).lastrowid
    return {"id": lesson_id}


@router.put("/lessons/{lesson_id}")
def update_lesson(lesson_id: int, data: Lesson, db: DB, staff: Staff):
    with db:
        result = db.execute("UPDATE lessons SET title=?,content=?,respiratory=? WHERE id=?",
                            (data.title, data.content, data.respiratory, lesson_id))
        if not result.rowcount:
            raise HTTPException(404, "Lesson unavailable.")
    return {"id": lesson_id}


@router.post("/courses/{course_id}/announcements")
def announce(course_id: int, data: Announcement, db: DB, staff: Staff):
    course_for(db, course_id, None)
    with db:
        db.execute("INSERT INTO announcements(course_id,message) VALUES (?,?)", (course_id, data.message))
    return {"ok": True}


@router.post("/courses/{course_id}/assignments")
def create_assignment(course_id: int, data: Assignment, db: DB, staff: Staff):
    course_for(db, course_id, None)
    with db:
        assignment_id = db.execute(
            "INSERT INTO assignments(course_id,title,instructions,max_points) VALUES (?,?,?,?)",
            (course_id, data.title, data.instructions, data.max_points)).lastrowid
    return {"id": assignment_id}


@router.post("/assignments/{assignment_id}/submission")
def submit(assignment_id: int, data: Submission, db: DB, student: Student):
    try:
        with db:
            result = db.execute("""INSERT INTO submissions(assignment_id,student_id,answer)
                SELECT a.id, e.student_id, ? FROM assignments a JOIN courses c ON c.id = a.course_id
                JOIN enrollments e ON e.course_id = c.id
                WHERE a.id = ? AND c.published = 1 AND e.student_id = ?""",
                (data.answer, assignment_id, student["id"]))
            if not result.rowcount:
                raise HTTPException(404, "Assignment unavailable.")
    except sqlite3.IntegrityError as exc:
        raise HTTPException(409, "This assignment already has a submission.") from exc
    return {"id": result.lastrowid}


@router.put("/submissions/{submission_id}/mark")
def mark(submission_id: int, data: Mark, db: DB, staff: Staff):
    assignment = db.execute("""SELECT a.max_points FROM submissions s
        JOIN assignments a ON a.id = s.assignment_id WHERE s.id = ?""", (submission_id,)).fetchone()
    if assignment is None:
        raise HTTPException(404, "Submission unavailable.")
    if data.points > assignment["max_points"]:
        raise HTTPException(422, "The mark exceeds the assignment's maximum points.")
    with db:
        db.execute("""INSERT INTO marks(submission_id,staff_id,points,feedback) VALUES (?,?,?,?)
            ON CONFLICT(submission_id) DO UPDATE SET staff_id=excluded.staff_id, points=excluded.points,
            feedback=excluded.feedback, marked_at=CURRENT_TIMESTAMP""",
            (submission_id, staff["id"], data.points, data.feedback))
    return {"ok": True}


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Create the first MedVerse staff account.")
    parser.add_argument("username")
    parser.add_argument("name")
    args = parser.parse_args()
    load_dotenv(ROOT / ".env")
    account = Account(username=args.username, name=args.name, role="staff")
    password = getpass("New password (at least 12 characters): ")
    if not 12 <= len(password) <= 128 or password != getpass("Confirm password: "):
        parser.error("Passwords must match and contain 12 to 128 characters.")
    initialize_portal()
    try:
        with closing(connection()) as db, db:
            add_account(db, account, password, False)
    except HTTPException as exc:
        parser.error(exc.detail)
    print("Staff account created.")
