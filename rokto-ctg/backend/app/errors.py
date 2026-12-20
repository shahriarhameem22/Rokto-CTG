from fastapi import HTTPException


def fail(status: int, en: str, bn: str) -> HTTPException:
    """An error the website can show in either language."""
    return HTTPException(status, detail={"en": en, "bn": bn})


def not_found() -> HTTPException:
    return fail(404, "We couldn't find that.", "এটি খুঁজে পাওয়া যায়নি।")


def forbidden() -> HTTPException:
    return fail(403, "You don't have access to this.", "এখানে আপনার প্রবেশাধিকার নেই।")
