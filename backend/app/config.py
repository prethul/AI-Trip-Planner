from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")
    app_env: str = "demo"
    frontend_url: str = "http://localhost:3000"
    database_url: str = "sqlite+aiosqlite:///./vromon.db"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    google_places_api_key: str = ""
    google_routes_api_key: str = ""
    google_geocoding_api_key: str = ""
    hotel_provider_base_url: str = ""
    hotel_provider_api_key: str = ""
    weather_api_base_url: str = "https://api.open-meteo.com/v1/forecast"
    timeout: int = 45
    osrm_car_url: str | None = None
    osrm_walk_url: str = ""
    osrm_motorcycle_url: str = ""

    @property
    def demo(self):
        return self.app_env == "demo"


settings = Settings()
if not settings.demo and (
    not settings.supabase_url.startswith("https://")
    or not settings.supabase_anon_key
    or not settings.database_url.startswith("postgresql+asyncpg://")
):
    raise RuntimeError("Configure production authentication and database")
