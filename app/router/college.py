"""The administrator's own college: its name, student link, export and end."""
from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.admin import Admin
from app.models.college import College, new_join_code
from app.schemas.college import CollegeDelete, CollegeResponse, CollegeUpdate
from app.services.college_service import delete_college, export_college
from app.services.sample_college import NotEmpty, add_sample
from app.utils.auth import get_current_admin, require_roles, verify_password

router = APIRouter(prefix="/college", tags=["College"],
                   dependencies=[Depends(require_roles("admin"))])


def _own(db: Session = Depends(get_db),
         current: Admin = Depends(get_current_admin)) -> College:
    return db.get(College, current.college_id)


@router.get("/", response_model=CollegeResponse)
def read(college: College = Depends(_own)):
    return college


@router.patch("/", response_model=CollegeResponse)
def rename(body: CollegeUpdate, college: College = Depends(_own),
           db: Session = Depends(get_db)):
    college.name = body.name.strip()
    db.commit()
    return college


@router.post("/join-code", response_model=CollegeResponse)
def replace_join_code(college: College = Depends(_own), db: Session = Depends(get_db)):
    """A new student link. The old one stops working; accounts stay."""
    college.join_code = new_join_code()
    db.commit()
    return college


@router.post("/sample", status_code=status.HTTP_201_CREATED)
def fill_with_sample(db: Session = Depends(get_db),
                     current: Admin = Depends(get_current_admin)) -> dict:
    """Put the invented college into this one, if it is still empty."""
    try:
        return {"classes": add_sample(db, current)}
    except NotEmpty as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))


@router.get("/export")
def export(college: College = Depends(_own), db: Session = Depends(get_db)) -> Response:
    """Everything stored about the college, as one JSON file."""
    return JSONResponse(
        jsonable_encoder(export_college(db, college)),
        headers={"Content-Disposition": 'attachment; filename="weft-export.json"'})


@router.delete("/", status_code=status.HTTP_204_NO_CONTENT)
def delete(body: CollegeDelete, college: College = Depends(_own),
           db: Session = Depends(get_db),
           current: Admin = Depends(get_current_admin)) -> None:
    """Delete the college, every account in it and everything it planned."""
    if body.name.strip() != college.name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "That is not the name of your college. Nothing was deleted.")
    if not verify_password(body.password, current.password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Your password is not correct. Nothing was deleted.")
    delete_college(db, college)
