"""python -m app.cli make-admin you@example.com"""
import sys

from sqlalchemy import select

from .core.db import SessionLocal
from .models import User


def main(argv: list[str]) -> None:
    if argv[:1] != ["make-admin"] or len(argv) != 2:
        sys.exit(__doc__)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == argv[1].lower()))
        if not user:
            sys.exit("No such user. Register in the app first.")
        user.role = "admin"
        db.commit()
        print(f"{user.email} is now an admin")


if __name__ == "__main__":
    main(sys.argv[1:])
