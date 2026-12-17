"""Local operator only. Never accepts passwords in command arguments."""

import argparse
import getpass

import api


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("role", choices=["admin", "partner", "reset-password"])
    parser.add_argument("email", type=api.address)
    parser.add_argument("--name")
    parser.add_argument("--college", type=int, default=1)
    parser.add_argument("--restaurant", type=int)
    args = parser.parse_args()
    if args.email.endswith("@campus.demo"):
        parser.error("Demo identities are disabled")
    if args.role != "reset-password" and not args.name:
        parser.error("Specify --name")
    if (args.role == "partner") != bool(args.restaurant):
        parser.error("Specify --restaurant only for a partner")
    password = getpass.getpass("New account password (12+ characters): ")
    if len(password.strip()) < 12 or password != getpass.getpass("Confirm: "):
        parser.error("Passwords must match and have at least 12 characters")
    with api.Session(api.engine) as s:
        api.begin(s)
        existing = api.one(s, api.User, email=args.email)
        if args.role == "reset-password":
            if not existing:
                parser.error("Unknown account")
            api.replace_password(s, existing, password)
            s.commit()
            print("Password changed. Existing sessions revoked.")
            return
        if existing:
            parser.error("Email already registered")
        if not s.get(api.College, args.college) or not api.active_campus(
            s, args.college
        ):
            parser.error("Invalid college")
        user = api.account(s, args.name, args.email, password, args.college, args.role)
        if args.restaurant:
            shop = s.get(api.Shop, args.restaurant)
            if not shop or (
                shop.owner
                and not s.get(api.User, shop.owner).email.endswith("@campus.demo")
            ):
                parser.error("Restaurant unavailable or assigned")
            shop.owner = user.id
        s.commit()
    print("Provisioned", args.role)


if __name__ == "__main__":
    main()
