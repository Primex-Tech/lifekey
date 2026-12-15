import httpx

from config import settings


async def horizon_get(path: str) -> dict:
    url = f"{settings.stellar_horizon_url.rstrip('/')}{path}"
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.json()
