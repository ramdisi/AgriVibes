from pydantic import BaseModel,Field

class Farmer(BaseModel):
    """The farmer app acting for"""
    id:str=Field(description="unique id for auth service isuues",examples=["frm_7f3a9c2e"])
    name:str