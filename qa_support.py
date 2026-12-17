"""Isolated tests only. Never imported by the application."""

import os
import secrets

import api as a

password = os.getenv("QA_PASSWORD") or secrets.token_urlsafe(24)
digest = a.hashed(password)


def provision(s):
    for i, k in enumerate(["student", "partner", "admin", "friend"], 1):
        u = s.get(a.User, i)
        u.email = k + "@example.org"
        u.password = digest
        b = a.one(s, a.Budget, student=i)
        b.daily, b.monthly = 200, 3000


def reset(s):
    for table in reversed(a.Base.metadata.sorted_tables):
        s.execute(table.delete())
    s.expunge_all()
    a.seed(s)
    a.add(s, a.Revision, number=2)
    a.extend_demo(s)
    a.init_hours(s)
    a.add(s, a.Revision, number=4)
    provision(s)
    a.limits.clear()


def configure():
    a.fixture_reset = reset
    with a.Session(a.engine) as s:
        provision(s)
        s.commit()
