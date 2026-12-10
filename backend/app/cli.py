import argparse
from getpass import getpass

from sqlalchemy import select

from app.database import SessionLocal
from app.models import StaffUser
from app.security import hash_password


def create_admin() -> None:
    email = input("Staff email: ").strip().lower()
    if "@" not in email or len(email) > 254:
        raise SystemExit("Enter a valid email address.")
    password = getpass("New staff password (12+ characters): ")
    confirmation = getpass("Confirm password: ")
    if len(password) < 12:
        raise SystemExit("Use at least 12 characters.")
    if password != confirmation:
        raise SystemExit("The passwords did not match.")

    with SessionLocal() as session:
        if session.scalar(select(StaffUser).where(StaffUser.email == email)):
            raise SystemExit("A staff account with that email already exists.")
        session.add(StaffUser(email=email, password_hash=hash_password(password)))
        session.commit()
    print(f"Staff account created for {email}.")


def main() -> None:
    parser = argparse.ArgumentParser(description="CivicLens local staff account tools")
    parser.add_argument("command", choices=["create-admin"])
    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin()


if __name__ == "__main__":
    main()
