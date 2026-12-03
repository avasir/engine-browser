from pydantic import BaseModel, Field


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    engineKey: str = Field(min_length=1, max_length=40)


class OkResponse(BaseModel):
    code: int = 0
    data: object
