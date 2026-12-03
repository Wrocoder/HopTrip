"""Bounded Wikimedia reads for the editorial CLI."""
import hashlib
import json
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from random import uniform
from re import fullmatch
from tempfile import NamedTemporaryFile
from time import monotonic, sleep
from urllib.parse import urlsplit

import httpx

from app.schemas.explore import PHOTO_LICENSES

USER_AGENT = "HopTripExplore/1.0 (https://hoptrip.pl/info/contact)"
WIKIDATA = "https://www.wikidata.org/w/api.php"
COMMONS = "https://commons.wikimedia.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"
MAX_JSON = 2_000_000


class SourceError(ValueError):
    pass


class PlainText(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        self.parts.append(data)


def text_only(value: str) -> str:
    parser = PlainText()
    parser.feed(value)
    return " ".join("".join(parser.parts).split())


def retry_seconds(value: str | None, attempt: int) -> float:
    if value:
        try:
            return max(0, int(value))
        except ValueError:
            try:
                instant = parsedate_to_datetime(value)
                if instant.tzinfo:
                    return max(0, (instant - datetime.now(UTC)).total_seconds())
            except (TypeError, ValueError, OverflowError):
                pass
    return 2**attempt + uniform(0, 0.25)


class Wikimedia:
    def __init__(self, client: httpx.Client, cache: Path) -> None:
        self.client = client
        self.cache = cache
        self.requests = 0

    def _read(self, endpoint: str, params: dict[str, str]) -> dict:
        if endpoint not in (WIKIDATA, COMMONS, SPARQL):
            raise SourceError("Unapproved Wikimedia endpoint")
        cache_key = hashlib.sha256(json.dumps([endpoint, params], sort_keys=True).encode()).hexdigest()
        path = self.cache / (cache_key + ".json")
        try:
            stat = path.stat()
            age = datetime.now(UTC) - datetime.fromtimestamp(stat.st_mtime, UTC)
            # Windows file and wall-clock readings can differ slightly on a fresh write.
            if -timedelta(seconds=2) <= age < timedelta(days=1) and stat.st_size <= MAX_JSON:
                data = json.loads(path.read_bytes())
                if isinstance(data, dict) and "error" not in data:
                    return data
        except (OSError, ValueError):
            pass

        for attempt in range(3):
            # One request at a time with a minimum interval, including across provider methods.
            if self.requests:
                sleep(1)
            self.requests += 1
            delay = retry_seconds(None, attempt)
            deadline = monotonic() + 15
            try:
                with self.client.stream(
                    "GET", endpoint, params=params, headers={"User-Agent": USER_AGENT},
                    timeout=httpx.Timeout(8.0), follow_redirects=False,
                ) as response:
                    if response.status_code in (429, 500, 502, 503, 504):
                        delay = retry_seconds(response.headers.get("Retry-After"), attempt)
                    elif response.status_code == 200:
                        data = bytearray()
                        for chunk in response.iter_bytes(chunk_size=65536):
                            data.extend(chunk)
                            if monotonic() > deadline:
                                raise SourceError("Wikimedia response exceeded the time limit")
                            if len(data) > MAX_JSON:
                                raise SourceError("Wikimedia response too large")
                        try:
                            result = json.loads(data)
                        except ValueError as exc:
                            raise SourceError("Invalid Wikimedia response") from exc
                        if not isinstance(result, dict):
                            raise SourceError("Invalid Wikimedia response")
                        if "error" not in result:
                            self.cache.mkdir(parents=True, exist_ok=True)
                            with NamedTemporaryFile(dir=self.cache, delete=False) as handle:
                                temporary = Path(handle.name)
                                handle.write(data)
                            try:
                                temporary.replace(path)
                            finally:
                                temporary.unlink(missing_ok=True)
                            return result
                        error = result["error"]
                        if not isinstance(error, dict) or error.get("code") != "maxlag":
                            raise SourceError("Wikimedia rejected the request")
                    else:
                        raise SourceError(f"Wikimedia HTTP {response.status_code}")
            except httpx.RequestError:
                pass
            if attempt < 2 and delay <= 15:
                sleep(delay)
            else:
                raise SourceError("Wikimedia temporarily unavailable")

        raise AssertionError("bounded retry loop exhausted")

    def entities(self, ids: list[str]) -> dict:
        ids = sorted(set(ids))
        if not ids or len(ids) > 100:
            raise SourceError("Require 1–100 reviewed Wikidata IDs")
        if any(not fullmatch(r"Q[1-9][0-9]{0,29}", qid) for qid in ids):
            raise SourceError("Invalid Wikidata ID")
        entities = {}
        for start in range(0, len(ids), 10):
            data = self._read(WIKIDATA, {
                "action": "wbgetentities", "ids": "|".join(ids[start:start + 10]),
                "props": "claims|labels|sitelinks", "languages": "en|pl",
                "format": "json", "maxlag": "5",
            })
            if not isinstance(data.get("entities"), dict):
                raise SourceError("Missing Wikidata entities")
            entities.update(data["entities"])
        return entities

    def discover(self, bounds: tuple[float, float, float, float], limit: int = 50) -> list[str]:
        south, west, north, east = bounds
        if not (-90 <= south < north <= 90 and -180 <= west < east <= 180
                and north - south <= .5 and east - west <= .5 and 1 <= limit <= 100):
            raise SourceError("Expected bounded city area (up to 0.5 degrees) and 1–100 results")
        # Direct types only. Do not traverse the global subclass graph.
        query = f"""SELECT DISTINCT ?item WHERE {{
          SERVICE wikibase:box {{
            ?item wdt:P625 ?point .
            bd:serviceParam wikibase:cornerSouthWest "Point({west} {south})"^^geo:wktLiteral .
            bd:serviceParam wikibase:cornerNorthEast "Point({east} {north})"^^geo:wktLiteral .
          }}
          VALUES ?kind {{ wd:Q33506 wd:Q16970 wd:Q16823155 wd:Q174782 wd:Q4989906 }}
          ?item wdt:P31 ?kind .
        }} LIMIT {limit}"""
        data = self._read(SPARQL, {"query": query, "format": "json"})
        try:
            ids = [row["item"]["value"].rsplit("/", 1)[-1] for row in data["results"]["bindings"]]
        except (KeyError, TypeError, AttributeError) as exc:
            raise SourceError("Invalid Wikidata candidate response") from exc
        if len(ids) > limit or any(not fullmatch(r"Q[1-9][0-9]{0,29}", key) for key in ids):
            raise SourceError("Invalid Wikidata candidate ID")
        return sorted(set(ids))

    def photo(self, title: str) -> dict:
        if not title.startswith("File:") or len(title) > 220 or "|" in title:
            raise SourceError("Expected one Commons File: title")
        data = self._read(COMMONS, {
            "action": "query", "titles": title, "prop": "imageinfo",
            "iiprop": "url|size|extmetadata|mime",
            "format": "json", "formatversion": "2", "maxlag": "5",
        })
        try:
            info = data["query"]["pages"][0]["imageinfo"][0]
            meta = {key: entry["value"] for key, entry in info["extmetadata"].items()
                    if isinstance(entry.get("value"), str)}
            name = text_only(meta.get("Attribution") or meta["Artist"])
            license_name = meta["LicenseShortName"]
            license_url = meta["LicenseUrl"]
            file_url, download = info["descriptionurl"], info["url"].split("?")[0]
            width, height = info["width"], info["height"]
        except (KeyError, IndexError, TypeError, AttributeError) as exc:
            raise SourceError("Incomplete Commons metadata") from exc
        if (PHOTO_LICENSES.get(license_name, "").rstrip("/") != license_url.rstrip("/")
                or not name or text_only(meta.get("Restrictions", ""))
                or license_name not in PHOTO_LICENSES
                or info.get("mime") != "image/jpeg"
                or urlsplit(file_url).netloc != "commons.wikimedia.org"
                or urlsplit(file_url).scheme != "https"
                or urlsplit(download).netloc != "upload.wikimedia.org"
                or urlsplit(download).scheme != "https"
                or not isinstance(width, int) or not isinstance(height, int)
                or not (1 <= width <= 1200 and 1 <= height <= 1200)):
            raise SourceError("Commons image has unsupported license or delivery metadata")
        return {"source": file_url, "download": download, "author": name, "license": license_name,
                "license_url": PHOTO_LICENSES[license_name], "width": width, "height": height}
