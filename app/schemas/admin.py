from pydantic import BaseModel, EmailStr, Field
from app.models.admin import AdminRole

class AdminCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(max_length=100)
    password: str = Field(min_length=8, max_length=128)
    # Required: a forgotten field must not hand out admin rights.
    role: AdminRole


class NewAccount(BaseModel):
    """What everybody types to get an account.

    There is no role here on purpose: who signs up a college becomes its
    administrator, who joins one becomes a student, and an administrator hands
    out the rest with ``POST /auth/users``.
    """
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(max_length=100)
    password: str = Field(min_length=8, max_length=128)


class SignUp(NewAccount):
    college: str = Field(min_length=2, max_length=120)
    # Fill the new college with an invented one, to look around in.
    sample: bool = False


class Join(NewAccount):
    code: str = Field(max_length=20)


class JoinInvitation(BaseModel):
    college: str


class SignInOptions(BaseModel):
    """What this installation offers people without an account."""
    sign_up: bool
    email: bool
    # What one college may use here; 0 is no limit.
    plans_per_day: int
    max_records: int


class EmailOnly(BaseModel):
    email: EmailStr


class TokenOnly(BaseModel):
    token: str = Field(max_length=2000)


class NewPassword(TokenOnly):
    password: str = Field(min_length=8, max_length=128)


class OwnPassword(BaseModel):
    password: str


class AdminUpdate(BaseModel):
    """Omitted fields stay as they are."""
    role: AdminRole | None = None
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class AdminResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    is_active: bool
    role: AdminRole

    class Config:
        from_attributes = True

class AdminLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    id: int | None = None

class MeResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: AdminRole
    college: str
    # False only where this installation can send the email that confirms it.
    email_confirmed: bool
