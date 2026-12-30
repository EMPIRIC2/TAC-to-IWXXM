"""``POST /convert``: TAC text or files to IWXXM. [Corpus: api §convert] [Corpus: fr FR-105]"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ValidationError
from python_multipart.exceptions import FormParserError
from starlette.datastructures import UploadFile

from src.api_errors import api_error
from src.models.public_api import ConvertOptions, ConvertRequest, ConvertResponse
from src.msgspec_http import msgspec_json_response
from src.services.convert_reports import MAX_REPORTS, SourceReport, convert_report, split_reports
from src.utilities.step_times import StepTimes
from src.utilities.tac_input import read_uploaded_text

router = APIRouter(prefix="/api/v1", tags=["Convert and check"])


def _form_schema() -> dict[str, Any]:
    """
    Describe the multipart form: the JSON inputs, with ``files`` in place of ``tac``.

    Returns
    -------
    dict[str, Any]
        JSON schema.
    """
    schema = ConvertOptions.model_json_schema()
    files = {
        "type": "array",
        "minItems": 1,
        "items": {"type": "string", "format": "binary"},
        "description": "UTF-8 text files, plain or gzip. Each holds what tac can hold",
    }
    return {
        **schema,
        "title": "ConvertFiles",
        "properties": {"files": files, **schema["properties"]},
        "required": ["files", *schema["required"]],
    }


def _parse[Model: BaseModel](model: type[Model], raw: bytes | str) -> Model:
    """
    Read the inputs of a request.

    Parameters
    ----------
    model : type[Model]
        Request model.
    raw : bytes | str
        JSON text.

    Returns
    -------
    Model
        Inputs.

    Raises
    ------
    RequestValidationError
        When an input is unknown, missing or wrong.
    """
    try:
        return model.model_validate_json(raw)
    except ValidationError as exc:
        raise RequestValidationError(exc.errors(include_input=False, include_url=False)) from exc


async def _read_form(request: Request) -> tuple[ConvertOptions, list[str]]:
    """
    Read a multipart form with files.

    Parameters
    ----------
    request : Request
        Request.

    Returns
    -------
    tuple[ConvertOptions, list[str]]
        Inputs and the text of each file.

    Raises
    ------
    HTTPException
        400 for a file that cannot be read, 422 without a file.
    """
    async with request.form() as form:
        items = form.multi_items()
        files = [value for name, value in items if name == "files" and isinstance(value, UploadFile)]
        # A file under another name is named by the model as an unknown input.
        fields: dict[str, str | bool] = {
            name: value if isinstance(value, str) else "" for name, value in items if name != "files"
        }
        # A form has only text values.
        if fields.get("keep_remarks") in {"true", "false"}:
            fields["keep_remarks"] = fields["keep_remarks"] == "true"
        options = _parse(ConvertOptions, json.dumps(fields))
        if not files:
            raise api_error(422, "missing_input", "files: at least one file is needed", "Or send tac as JSON.")
        texts: list[str] = []
        for upload in files:
            text, problem = await read_uploaded_text(upload)
            if text is None:
                message = f"The file {upload.filename or 'without a name'} cannot be read: {problem}"
                raise api_error(400, "unreadable_file", message, "Send UTF-8 text files, plain or gzip.")
            texts.append(text)
    return options, texts


@router.post(
    "/convert",
    response_model=ConvertResponse,
    summary="Convert TAC to IWXXM",
    responses={
        400: {"description": "A file or the form cannot be read"},
        415: {"description": "The request is neither JSON nor a form with files"},
        422: {"description": "An input is unknown, missing or not valid"},
    },
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {"schema": ConvertRequest.model_json_schema()},
                "multipart/form-data": {"schema": _form_schema()},
            },
        }
    },
)
async def convert(request: Request) -> Response:
    """
    Convert one report, several reports or a bulletin.

    The answer has one entry per report, in order. A report that cannot be converted
    has ``ok: false`` and its issues; the other reports are still converted. The TAC
    rules always run. ``POST /validate`` checks the IWXXM against the schema.

    Parameters
    ----------
    request : Request
        JSON body, or a multipart form with files.

    Returns
    -------
    Response
        One entry per report.

    Raises
    ------
    HTTPException
        400, 415 or 422 when the request itself is wrong.
    """
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    options: ConvertOptions
    if content_type == "application/json":
        body = _parse(ConvertRequest, await request.body())
        options, texts = body, [body.tac]
    elif content_type == "multipart/form-data":
        try:
            options, texts = await _read_form(request)
        except FormParserError as exc:
            raise api_error(400, "bad_request", "The multipart form is not valid.", "Or send tac as JSON.") from exc
    else:
        raise api_error(
            415,
            "unsupported_media_type",
            "This route takes JSON, or multipart/form-data with files.",
            "Send the inputs as JSON with the header Content-Type: application/json.",
        )
    times = StepTimes()
    with times.step("split"):
        reports: list[SourceReport] = [report for text in texts for report in split_reports(text, options)]
    if len(reports) > MAX_REPORTS:
        message = f"The request has {len(reports)} reports. The limit is {MAX_REPORTS}."
        raise api_error(422, "too_many_reports", message, "Send them in several requests.")
    answers = [await convert_report(report, options, times) for report in reports]
    response = msgspec_json_response(ConvertResponse(ok=all(answer.ok for answer in answers), reports=answers))
    response.headers["Server-Timing"] = times.header()
    return response
