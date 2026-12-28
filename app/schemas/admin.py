from pydantic import BaseModel, EmailStr, Field
from app.models.admin import AdminRole

class AdminCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(max_length=100)
    password: str = Field(min_length=8, max_length=128)
    # Required: a forgotten field must not hand out admin rights.
    role: AdminRole


class RegisterRequest(BaseModel):
    """Public self-registration — deliberately has NO role field.

    Self-registration must never grant elevated roles (a public endpoint
    accepting a role would be vertical privilege escalation). The account is
    created with the least-privilege default; admins provision other roles via
    ``POST /auth/users``.
    """
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(max_length=100)
    password: str = Field(min_length=8, max_length=128)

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
